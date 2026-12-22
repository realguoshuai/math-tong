/**
 * 「刷思路」视图：三步破题脚手架 + 初中急救联动 + 错因归类 + AI 追问预留
 */

import { askCoach, isAiReady } from '../ai-coach.js';
import { getCatalog, getChapterMeta, getFormulaById, getJuniorById, loadAllGrades, loadGradeData } from '../data-loader.js';
import { escapeHtml, renderDisplayMath, renderRichText } from '../math-render.js';
import { renderJuniorPills } from '../components/junior-drawer.js';
import { store } from '../store.js';

const viewState = {
  gradeId: null,
  filter: 'all', // 'all' | 'wrong' | 'L1' | 'L2' | 'L3'
  currentProblemId: null,
  unlockedStep: 0, // 0, 1, 2, 3
  aiReply: '',
  aiLoading: false
};

const RESULT_META = {
  solved: { cls: 'badge-ok', text: '已独立拿下' },
  forgot_formula: { cls: 'badge-warn', text: '上次：公式忘了' },
  no_idea: { cls: 'badge-err', text: '上次：没思路' },
  calc_error: { cls: 'badge-warn', text: '上次：计算粗心' }
};

export async function renderProblemsView(container, ctx, params = {}) {
  const state = store.getState();
  const catalog = getCatalog();

  // 确保跨学段公式引用（如高三题引用高一正弦定理）均可查到
  await loadAllGrades();

  if (params.gradeId) {
    viewState.gradeId = params.gradeId;
    store.setActiveGrade(params.gradeId);
  } else if (!viewState.gradeId) {
    viewState.gradeId = state.activeGrade || 'g1';
  }

  if (params.onlyWrong) {
    viewState.filter = 'wrong';
  }

  const gradeMeta = catalog.grades.find((g) => g.id === viewState.gradeId) || catalog.grades[0];
  const { problems } = await loadGradeData(gradeMeta.id);

  const filtered = problems.filter((p) => {
    if (viewState.filter === 'wrong') {
      const rec = state.problemRecords[p.id];
      return rec && rec.result !== 'solved';
    }
    if (['L1', 'L2', 'L3'].includes(viewState.filter)) {
      return p.level === viewState.filter;
    }
    return true;
  });

  if (params.problemId && filtered.some((p) => p.id === params.problemId)) {
    viewState.currentProblemId = params.problemId;
    viewState.unlockedStep = 0;
    viewState.aiReply = '';
  } else if (!filtered.some((p) => p.id === viewState.currentProblemId)) {
    viewState.currentProblemId = filtered[0]?.id || null;
    viewState.unlockedStep = 0;
    viewState.aiReply = '';
  }

  const currentIdx = filtered.findIndex((p) => p.id === viewState.currentProblemId);
  const current = currentIdx >= 0 ? filtered[currentIdx] : null;

  container.innerHTML = `
    <div class="segment-bar">
      ${catalog.grades
        .map(
          (g) => `
        <button type="button" class="segment-btn ${g.id === gradeMeta.id ? 'active' : ''}" data-prob-grade="${escapeHtml(g.id)}">
          ${escapeHtml(g.label)}
        </button>`
        )
        .join('')}
    </div>

    <div class="segment-bar">
      ${[
        ['all', `全部 (${problems.length})`],
        ['wrong', '只练错题'],
        ['L1', 'L1 直套'],
        ['L2', 'L2 变式'],
        ['L3', 'L3 新高考风']
      ]
        .map(
          ([key, label]) => `
        <button type="button" class="chapter-chip ${viewState.filter === key ? 'active' : ''}" data-prob-filter="${key}">
          ${escapeHtml(label)}
        </button>`
        )
        .join('')}
    </div>

    ${current
      ? renderProblemWorkspace(current, currentIdx, filtered, state.problemRecords[current.id])
      : `<div class="card empty-state">
           当前筛选条件下没有题目。<br>
           <button type="button" class="btn btn-soft btn-sm mt-12" id="btn-reset-filter">显示本学段全部题目</button>
         </div>`}
  `;

  container.querySelectorAll('[data-prob-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.gradeId = btn.dataset.probGrade;
      viewState.filter = 'all';
      viewState.currentProblemId = null;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      store.setActiveGrade(viewState.gradeId);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-prob-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.filter = btn.dataset.probFilter;
      viewState.currentProblemId = null;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-reset-filter')?.addEventListener('click', () => {
    viewState.filter = 'all';
    renderProblemsView(container, ctx);
  });

  if (!current) return;

  container.querySelector('#btn-prev-prob')?.addEventListener('click', () => {
    if (currentIdx > 0) {
      viewState.currentProblemId = filtered[currentIdx - 1].id;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      renderProblemsView(container, ctx);
    }
  });

  container.querySelector('#btn-next-prob')?.addEventListener('click', () => {
    if (currentIdx < filtered.length - 1) {
      viewState.currentProblemId = filtered[currentIdx + 1].id;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      renderProblemsView(container, ctx);
    }
  });

  container.querySelectorAll('[data-jump-prob]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.currentProblemId = btn.dataset.jumpProb;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-unlock-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetStep = Number(btn.dataset.unlockStep);
      viewState.unlockedStep = Math.max(viewState.unlockedStep, targetStep);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-record-result]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const result = btn.dataset.recordResult;
      store.recordProblem(current.id, result, viewState.unlockedStep);
      const msgs = {
        solved: '拿下！继续保持这份手感',
        forgot_formula: '已收入错题本（公式型），顺手去「公式」里复习一下',
        no_idea: '已收入错题本（思路型），把第 1 步翻译套路多看两遍',
        calc_error: '已收入错题本（计算型），下次留意防错自查'
      };
      ctx.toast(msgs[result] || '已记录');
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-ask-ai')?.addEventListener('click', async () => {
    const input = container.querySelector('#ai-question-input');
    const q = input?.value?.trim() || '我卡在这一步了，请用最简单的大白话告诉我第一步怎么想？';
    const relatedFormulas = (current.step2_formulas.formulaRefs || []).map(getFormulaById).filter(Boolean);
    const relatedJunior = (current.step2_formulas.juniorRefs || []).map(getJuniorById).filter(Boolean);

    viewState.aiLoading = true;
    renderProblemsView(container, ctx);
    try {
      const res = await askCoach({
        problem: current,
        unlockedStep: viewState.unlockedStep,
        userQuestion: q,
        relatedFormulas,
        relatedJunior
      });
      viewState.aiReply = res.message;
    } catch (err) {
      viewState.aiReply = `请求失败：${err.message}`;
    } finally {
      viewState.aiLoading = false;
      renderProblemsView(container, ctx);
    }
  });
}

function renderProblemWorkspace(prob, idx, list, record) {
  const ch = getChapterMeta(prob.chapterId);
  const resMeta = record ? RESULT_META[record.result] : null;
  const formulaCards = (prob.step2_formulas.formulaRefs || []).map(getFormulaById).filter(Boolean);
  const step = viewState.unlockedStep;

  return `
    <div class="segment-bar">
      ${list
        .map(
          (item, i) => `
        <button type="button" class="chapter-chip ${item.id === prob.id ? 'active' : ''}" data-jump-prob="${escapeHtml(item.id)}">
          第 ${i + 1} 题
        </button>`
        )
        .join('')}
    </div>

    <article class="card">
      <div class="section-head">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge badge-primary">${escapeHtml(prob.levelLabel)}</span>
          <span class="badge badge-muted">${escapeHtml(ch?.name || '')}</span>
        </div>
        ${resMeta ? `<span class="badge ${resMeta.cls}">${resMeta.text}</span>` : `<span class="section-hint">${idx + 1}/${list.length}</span>`}
      </div>

      <h2 class="section-title">${escapeHtml(prob.title)}</h2>
      <div class="info-box" style="font-size:15px;line-height:1.75;">
        ${renderRichText(prob.stem)}
      </div>

      <div class="scaffold-stack">
        <!-- 第 1 步：翻译题干 -->
        <div class="scaffold-step ${step >= 1 ? 'unlocked' : ''}">
          <button type="button" class="scaffold-trigger" data-unlock-step="1">
            <span>① 第 1 步 · 翻译题干（看条件找信号）</span>
            <span>${step >= 1 ? '已展开' : '点我提示 ›'}</span>
          </button>
          ${step >= 1
            ? `<div class="scaffold-body">
                 <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
                   ${prob.step1_decode.keywords.map((kw) => `<span class="badge badge-primary">关键词：${renderRichText(kw)}</span>`).join('')}
                 </div>
                 <div>${renderRichText(prob.step1_decode.translation)}</div>
               </div>`
            : ''}
        </div>

        <!-- 第 2 步：召唤公式 -->
        <div class="scaffold-step ${step >= 2 ? 'unlocked' : ''}">
          <button type="button" class="scaffold-trigger" data-unlock-step="2">
            <span>② 第 2 步 · 召唤公式（打通思路桥梁）</span>
            <span>${step >= 2 ? '已展开' : '点我提示 ›'}</span>
          </button>
          ${step >= 2
            ? `<div class="scaffold-body">
                 <div>${renderRichText(prob.step2_formulas.bridgeTip)}</div>
                 ${formulaCards
                   .map(
                     (fc) => `
                   <div class="ref-formula-card">
                     <div class="info-box-title" style="margin-bottom:2px;">高中核心公式 · ${escapeHtml(fc.title)}</div>
                     ${renderDisplayMath(fc.formula)}
                   </div>`
                   )
                   .join('')}
                 ${renderJuniorPills(prob.step2_formulas.juniorRefs)}
               </div>`
            : ''}
        </div>

        <!-- 第 3 步：分步拆解 -->
        <div class="scaffold-step ${step >= 3 ? 'unlocked' : ''}">
          <button type="button" class="scaffold-trigger" data-unlock-step="3">
            <span>③ 第 3 步 · 分步拆解与答案自查</span>
            <span>${step >= 3 ? '已展开' : '查看解析 ›'}</span>
          </button>
          ${step >= 3
            ? `<div class="scaffold-body">
                 <ol class="step-list">
                   ${prob.step3_solve.steps.map((s) => `<li>${renderRichText(s)}</li>`).join('')}
                 </ol>
                 <div class="info-box" style="background:var(--ok-bg);color:var(--ok-text);margin-top:12px;">
                   <strong>标准答案：</strong>${renderRichText(prob.step3_solve.answer)}
                 </div>
                 <div class="info-box pitfall">
                   <div class="info-box-title">考场防错自查</div>
                   <div>${renderRichText(prob.step3_solve.checkTip)}</div>
                 </div>
               </div>`
            : ''}
        </div>
      </div>

      <!-- 温和归因复盘 -->
      <div class="mt-12">
        <div class="section-hint" style="margin-bottom:8px;">做完或看完提示后，选一下你的真实情况（自动沉淀错题本）：</div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary btn-sm" data-record-result="solved">独立拿下</button>
          <button type="button" class="btn btn-outline btn-sm" data-record-result="forgot_formula">公式忘了</button>
          <button type="button" class="btn btn-outline btn-sm" data-record-result="no_idea">没思路</button>
          <button type="button" class="btn btn-outline btn-sm" data-record-result="calc_error">计算粗心</button>
        </div>
      </div>

      <!-- 上一题 / 下一题 -->
      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" id="btn-prev-prob" ${idx <= 0 ? 'disabled style="opacity:.45;"' : ''}>← 上一题</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-next-prob" ${idx >= list.length - 1 ? 'disabled style="opacity:.45;"' : ''}>下一题 →</button>
      </div>
    </article>

    <!-- AI 助教预留追问卡 -->
    <section class="card">
      <div class="section-head">
        <h3 class="section-title">AI 思路追问</h3>
        <span class="badge ${isAiReady() ? 'badge-ok' : 'badge-muted'}">${isAiReady() ? '已连接模型' : '纯静态预留接口'}</span>
      </div>
      <div style="display:flex;gap:8px;">
        <input id="ai-question-input" class="field-input" type="text" placeholder="哪一步看不懂？例如：为什么这里要乘 -1？">
        <button type="button" class="btn btn-soft btn-sm" id="btn-ask-ai" style="flex-shrink:0;" ${viewState.aiLoading ? 'disabled' : ''}>
          ${viewState.aiLoading ? '思考中…' : '问助教'}
        </button>
      </div>
      ${viewState.aiReply
        ? `<div class="info-box mt-8">${renderRichText(viewState.aiReply)}</div>`
        : ''}
    </section>
  `;
}
