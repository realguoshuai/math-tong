/**
 * 「公式」视图：按学段/章节精学 + 挖空快测 + 初中急救胶囊联动
 */

import { getCatalog, getChapterMeta, getJuniorList, loadGradeData } from '../data-loader.js';
import { escapeHtml, renderDisplayMath, renderRichText } from '../math-render.js';
import { renderJuniorPills } from '../components/junior-drawer.js';
import { store } from '../store.js';

const viewState = {
  gradeOrJunior: null,
  chapterId: 'all',
  mode: 'study', // 'study' | 'cloze'
  revealedClozeIds: new Set()
};

function statusMeta(progress) {
  if (!progress) return { cls: 'badge-muted', text: '未学' };
  if (progress.status === 'mastered') return { cls: 'badge-ok', text: '秒会' };
  if (progress.status === 'fuzzy') return { cls: 'badge-warn', text: '模糊' };
  return { cls: 'badge-err', text: '忘了' };
}

export async function renderFormulasView(container, ctx, params = {}) {
  const state = store.getState();
  const catalog = getCatalog();

  if (params.gradeId) {
    viewState.gradeOrJunior = params.gradeId;
    viewState.chapterId = 'all';
    if (params.gradeId !== 'junior') store.setActiveGrade(params.gradeId);
  } else if (!viewState.gradeOrJunior) {
    viewState.gradeOrJunior = state.activeGrade || 'g1';
  }

  const isJuniorTab = viewState.gradeOrJunior === 'junior';

  const gradeBarHtml = `
    <div class="segment-bar">
      ${catalog.grades
        .map(
          (g) => `
        <button type="button" class="segment-btn ${viewState.gradeOrJunior === g.id ? 'active' : ''}" data-grade-tab="${escapeHtml(g.id)}">
          ${escapeHtml(g.label)}
        </button>`
        )
        .join('')}
      <button type="button" class="segment-btn ${isJuniorTab ? 'active' : ''}" data-grade-tab="junior">
        ⚡ 初中急救箱
      </button>
    </div>
  `;

  if (isJuniorTab) {
    const juniors = getJuniorList();
    container.innerHTML = `
      ${gradeBarHtml}
      <div class="card">
        <div class="section-head">
          <h2 class="section-title">初中高频地基速查（${juniors.length} 张）</h2>
          <span class="badge badge-junior">高中必用前置</span>
        </div>
        <p class="section-hint mb-0">因式分解、配方法、韦达定理、二次函数……高中卡壳时十有八九卡在这里。</p>
      </div>
      ${juniors
        .map(
          (card) => `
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
        </article>`
        )
        .join('')}
    `;
    bindGradeSwitch(container, ctx);
    return;
  }

  const gradeMeta = catalog.grades.find((g) => g.id === viewState.gradeOrJunior) || catalog.grades[0];
  const { formulas } = await loadGradeData(gradeMeta.id);

  if (params.formulaId) {
    const target = formulas.find((f) => f.id === params.formulaId);
    if (target) viewState.chapterId = target.chapterId;
  }

  const filtered = viewState.chapterId === 'all'
    ? formulas
    : formulas.filter((f) => f.chapterId === viewState.chapterId);

  container.innerHTML = `
    ${gradeBarHtml}

    <div class="card" style="padding:12px 14px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
        <span class="section-hint">${escapeHtml(gradeMeta.label)} · 共 ${filtered.length} 张核心公式</span>
        <div class="btn-row" style="flex:0 0 auto;">
          <button type="button" class="btn btn-sm ${viewState.mode === 'study' ? 'btn-primary' : 'btn-outline'}" data-mode="study" style="min-width:auto;">精学卡片</button>
          <button type="button" class="btn btn-sm ${viewState.mode === 'cloze' ? 'btn-primary' : 'btn-outline'}" data-mode="cloze" style="min-width:auto;">挖空快测</button>
        </div>
      </div>
      <div class="segment-bar">
        <button type="button" class="chapter-chip ${viewState.chapterId === 'all' ? 'active' : ''}" data-chapter="all">全部章节</button>
        ${gradeMeta.chapters
          .map(
            (ch) => `
          <button type="button" class="chapter-chip ${viewState.chapterId === ch.id ? 'active' : ''}" data-chapter="${escapeHtml(ch.id)}">
            ${escapeHtml(ch.name)}
          </button>`
          )
          .join('')}
      </div>
    </div>

    ${filtered.length === 0
      ? '<div class="card empty-state">该章节暂未录入公式卡片。</div>'
      : filtered.map((f) => renderFormulaCard(f, state.formulaProgress[f.id])).join('')}
  `;

  bindGradeSwitch(container, ctx);

  container.querySelectorAll('[data-chapter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.chapterId = btn.dataset.chapter;
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.mode = btn.dataset.mode;
      viewState.revealedClozeIds.clear();
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-reveal-cloze]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.revealCloze;
      if (viewState.revealedClozeIds.has(id)) {
        viewState.revealedClozeIds.delete(id);
      } else {
        viewState.revealedClozeIds.add(id);
      }
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-mark-formula]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { markFormula, markStatus } = btn.dataset;
      store.markFormula(markFormula, markStatus);
      const tips = {
        mastered: '太棒了！已记为「秒会」，4 天后再巩固',
        fuzzy: '已记为「模糊」，明天优先安排复习',
        forgot: '没关系，已记为「忘了」，稍后优先重现'
      };
      ctx.toast(tips[markStatus] || '已记录');
      renderFormulasView(container, ctx);
    });
  });

  if (params.formulaId) {
    const targetEl = container.querySelector(`[data-formula-card="${CSS.escape(params.formulaId)}"]`);
    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function renderFormulaCard(f, progress) {
  const ch = getChapterMeta(f.chapterId);
  const st = statusMeta(progress);
  const revealed = viewState.revealedClozeIds.has(f.id);

  if (viewState.mode === 'cloze') {
    return `
      <article class="card" data-formula-card="${escapeHtml(f.id)}">
        <div class="section-head">
          <div>
            <span class="badge badge-primary">${escapeHtml(f.book)} · ${escapeHtml(ch?.name || '')}</span>
            <h3 class="section-title mt-8">${escapeHtml(f.title)}</h3>
          </div>
          <span class="badge ${st.cls}">${st.text}</span>
        </div>
        <div class="cloze-panel">
          <div class="info-box-title">先在脑子里默念答案</div>
          <div>${renderRichText(f.cloze?.prompt || '请默写出本条核心公式')}</div>
          ${revealed
            ? `
              <div class="cloze-answer">
                <div class="info-box-title">核对答案</div>
                <div>${renderRichText(f.cloze?.answer || '')}</div>
                ${renderDisplayMath(f.formula)}
              </div>
            `
            : ''}
        </div>
        <button type="button" class="btn btn-soft btn-block mt-8" data-reveal-cloze="${escapeHtml(f.id)}">
          ${revealed ? '收起答案' : '展开核对答案与原公式'}
        </button>
        ${renderJuniorPills(f.juniorRefs)}
        ${renderMarkRow(f.id)}
      </article>
    `;
  }

  return `
    <article class="card" data-formula-card="${escapeHtml(f.id)}">
      <div class="section-head">
        <div>
          <span class="badge badge-primary">${escapeHtml(f.book)} · ${escapeHtml(ch?.name || '')}</span>
          <h3 class="section-title mt-8">${escapeHtml(f.title)}</h3>
        </div>
        <span class="badge ${st.cls}">${st.text}</span>
      </div>

      ${renderDisplayMath(f.formula)}

      <div class="info-box">
        <div class="info-box-title">什么时候想到它（触发信号）</div>
        <div>${renderRichText(f.trigger)}</div>
      </div>

      <div class="info-box">
        <div class="info-box-title">人话记忆口诀</div>
        <div>${renderRichText(f.mnemonic)}</div>
      </div>

      ${f.variants
        ? `<div class="info-box">
             <div class="info-box-title">常见变形与延伸</div>
             <div>${renderRichText(f.variants)}</div>
           </div>`
        : ''}

      <div class="info-box pitfall">
        <div class="info-box-title">高频踩坑点</div>
        <div>${renderRichText(f.pitfall)}</div>
      </div>

      ${renderJuniorPills(f.juniorRefs)}
      ${renderMarkRow(f.id)}
    </article>
  `;
}

function renderMarkRow(formulaId) {
  return `
    <div class="btn-row mt-12">
      <button type="button" class="btn btn-outline btn-sm" data-mark-formula="${escapeHtml(formulaId)}" data-mark-status="forgot">忘了</button>
      <button type="button" class="btn btn-outline btn-sm" data-mark-formula="${escapeHtml(formulaId)}" data-mark-status="fuzzy">模糊</button>
      <button type="button" class="btn btn-primary btn-sm" data-mark-formula="${escapeHtml(formulaId)}" data-mark-status="mastered">秒会</button>
    </div>
  `;
}

function bindGradeSwitch(container, ctx) {
  container.querySelectorAll('[data-grade-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.gradeTab;
      viewState.gradeOrJunior = target;
      viewState.chapterId = 'all';
      if (target !== 'junior') store.setActiveGrade(target);
      renderFormulasView(container, ctx);
    });
  });
}
