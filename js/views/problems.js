/**
 * 「刷思路」视图（v2.0.0）：三步破题精讲 + 90道板书分步例题 + 270道三星分层刷题（5类错因 + 连对2次消错题）
 */

import { askCoach, isAiReady } from '../ai-coach.js';
import { getCatalog, getChapterMeta, getFormulaById, getJuniorById, loadAllGrades, loadGradeData } from '../data-loader.js';
import { escapeHtml, renderDisplayMath, renderRichText } from '../math-render.js';
import { renderJuniorPills } from '../components/junior-drawer.js';
import { CAUSE_MAP, ERROR_CAUSES, store } from '../store.js';

const viewState = {
  gradeId: null,
  track: 'scaffold', // 'scaffold' | 'examples' | 'drills'
  chapterId: 'all',
  // 三步破题状态
  scaffoldFilter: 'all', // 'all' | 'wrong' | 'L1' | 'L2' | 'L3'
  currentProblemId: null,
  unlockedStep: 0,
  aiReply: '',
  aiLoading: false,
  // 板书例题状态
  exampleOpenSteps: {}, // { [exampleId]: number }
  // 三星刷题状态（默认选中 ★ 基础题，对弱基础生零压迫）
  drillStar: '1', // 'all' | 'wrong' | '1' | '2' | '3'
  currentDrillId: null,
  drillChoice: null, // single: number | multi: Set<number> | fill: string
  drillSubmitted: false,
  drillRevealSolution: false
};

const OPT_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];
const QTYPE_LABEL = { 1: '单选题', 2: '多选题', 3: '填空题', 4: '解答题' };
const STAR_LABEL = { 1: '★ 基础', 2: '★★ 中档', 3: '★★★ 提升' };

export async function renderProblemsView(container, ctx, params = {}) {
  const state = store.getState();
  const catalog = getCatalog();

  await loadAllGrades();

  if (params.gradeId) {
    viewState.gradeId = params.gradeId;
    store.setActiveGrade(params.gradeId);
  } else if (!viewState.gradeId) {
    viewState.gradeId = state.activeGrade || 'g1';
  }

  if (params.track && ['scaffold', 'examples', 'drills'].includes(params.track)) {
    viewState.track = params.track;
  }
  if (params.chapterId !== undefined) {
    viewState.chapterId = params.chapterId || 'all';
  }
  if (params.onlyWrong) {
    viewState.scaffoldFilter = 'wrong';
    viewState.drillStar = 'wrong';
  }
  if (params.problemId) {
    viewState.track = 'scaffold';
    viewState.scaffoldFilter = 'all';
    viewState.currentProblemId = params.problemId;
    viewState.unlockedStep = 0;
    viewState.aiReply = '';
  }
  if (params.drillId) {
    viewState.track = 'drills';
    viewState.drillStar = 'all';
    viewState.chapterId = 'all';
    viewState.currentDrillId = params.drillId;
    resetDrillInput();
  }

  const gradeMeta = catalog.grades.find((g) => g.id === viewState.gradeId) || catalog.grades[0];
  const { problems, topics } = await loadGradeData(gradeMeta.id);

  const allGradeExamples = topics.flatMap((t) => t.examples || []);
  const allGradeDrills = topics.flatMap((t) => t.drills || []);

  // 高三保分目前仅有精编三步破题，自动回退到 scaffold
  if (topics.length === 0 && viewState.track !== 'scaffold') {
    viewState.track = 'scaffold';
  }

  const gradeBarHtml = `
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
  `;

  const trackBarHtml = `
    <div class="card" style="padding:10px 12px;">
      <div class="btn-row">
        <button type="button" class="btn btn-sm ${viewState.track === 'scaffold' ? 'btn-primary' : 'btn-outline'}" data-switch-track="scaffold">
          三步破题 (${problems.length})
        </button>
        ${allGradeExamples.length > 0
          ? `<button type="button" class="btn btn-sm ${viewState.track === 'examples' ? 'btn-primary' : 'btn-outline'}" data-switch-track="examples">
               板书例题 (${allGradeExamples.length})
             </button>`
          : ''}
        ${allGradeDrills.length > 0
          ? `<button type="button" class="btn btn-sm ${viewState.track === 'drills' ? 'btn-primary' : 'btn-outline'}" data-switch-track="drills">
               三星刷题 (${allGradeDrills.length})
             </button>`
          : ''}
      </div>
    </div>
  `;

  if (viewState.track === 'examples') {
    renderExamplesTrack(container, ctx, gradeMeta, topics, allGradeExamples, gradeBarHtml + trackBarHtml);
    return;
  }

  if (viewState.track === 'drills') {
    renderDrillsTrack(container, ctx, state, gradeMeta, topics, allGradeDrills, gradeBarHtml + trackBarHtml);
    return;
  }

  renderScaffoldTrack(container, ctx, state, gradeMeta, problems, gradeBarHtml + trackBarHtml);
}

function resetDrillInput() {
  viewState.drillChoice = null;
  viewState.drillSubmitted = false;
  viewState.drillRevealSolution = false;
}

function bindTopSwitchers(container, ctx) {
  container.querySelectorAll('[data-prob-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.gradeId = btn.dataset.probGrade;
      viewState.chapterId = 'all';
      viewState.scaffoldFilter = 'all';
      viewState.currentProblemId = null;
      viewState.currentDrillId = null;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      resetDrillInput();
      store.setActiveGrade(viewState.gradeId);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-switch-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.track = btn.dataset.switchTrack;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });
}

/* ==================== 轨道 1：三步破题脚手架 ==================== */
function renderScaffoldTrack(container, ctx, state, gradeMeta, problems, headerHtml) {
  const filtered = problems.filter((p) => {
    if (viewState.scaffoldFilter === 'wrong') {
      return Boolean(state.problemRecords[p.id]?.wrongActive);
    }
    if (['L1', 'L2', 'L3'].includes(viewState.scaffoldFilter)) {
      return p.level === viewState.scaffoldFilter;
    }
    return true;
  });

  if (!filtered.some((p) => p.id === viewState.currentProblemId)) {
    viewState.currentProblemId = filtered[0]?.id || null;
    viewState.unlockedStep = 0;
    viewState.aiReply = '';
  }

  const currentIdx = filtered.findIndex((p) => p.id === viewState.currentProblemId);
  const current = currentIdx >= 0 ? filtered[currentIdx] : null;

  container.innerHTML = `
    ${headerHtml}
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
        <button type="button" class="chapter-chip ${viewState.scaffoldFilter === key ? 'active' : ''}" data-prob-filter="${key}">
          ${escapeHtml(label)}
        </button>`
        )
        .join('')}
    </div>

    ${current
      ? renderScaffoldWorkspace(current, currentIdx, filtered, state.problemRecords[current.id])
      : `<div class="card empty-state">
           当前筛选条件下没有题目。<br>
           <button type="button" class="btn btn-soft btn-sm mt-12" id="btn-reset-filter">显示本学段全部题目</button>
         </div>`}
  `;

  bindTopSwitchers(container, ctx);

  container.querySelectorAll('[data-prob-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.scaffoldFilter = btn.dataset.probFilter;
      viewState.currentProblemId = null;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-reset-filter')?.addEventListener('click', () => {
    viewState.scaffoldFilter = 'all';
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
      const res = store.recordProblem(current.id, result, viewState.unlockedStep);
      if (result === 'solved') {
        if (res.cleared) ctx.toast('连续 2 次独立拿下，已正式移出错题本！');
        else if (res.wasWrong && res.wrongActive) ctx.toast('已连对 1 次，再独立拿下 1 次即可消错题！');
        else ctx.toast('拿下！继续保持这份手感');
      } else {
        const label = CAUSE_MAP[result]?.label || '错题';
        ctx.toast(`已记入错题本（${label}），后续连对 2 次自动消除`);
      }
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

function renderScaffoldWorkspace(prob, idx, list, record) {
  const ch = getChapterMeta(prob.chapterId);
  const formulaCards = (prob.step2_formulas.formulaRefs || []).map(getFormulaById).filter(Boolean);
  const step = viewState.unlockedStep;

  let statusHtml = `<span class="section-hint">${idx + 1}/${list.length}</span>`;
  if (record) {
    if (!record.wrongActive) {
      statusHtml = '<span class="badge badge-ok">已独立拿下</span>';
    } else if (record.consecutiveCorrect === 1) {
      statusHtml = '<span class="badge badge-warn">错题 · 再对 1 次消除</span>';
    } else {
      const cm = CAUSE_MAP[record.cause || record.result];
      statusHtml = `<span class="badge ${cm?.cls || 'badge-err'}">错题：${escapeHtml(cm?.label || '待攻克')}</span>`;
    }
  }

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
        ${statusHtml}
      </div>

      <h2 class="section-title">${escapeHtml(prob.title)}</h2>
      <div class="info-box" style="font-size:15px;line-height:1.75;">
        ${renderRichText(prob.stem)}
      </div>

      <div class="scaffold-stack">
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

      <div class="mt-12">
        <div class="section-hint" style="margin-bottom:8px;">五类精准归因（错题需连续 2 次独立拿下才会消除）：</div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary btn-sm" data-record-result="solved">✓ 独立拿下</button>
          ${ERROR_CAUSES.map(
            (c) => `<button type="button" class="btn btn-outline btn-sm" data-record-result="${c.id}">${escapeHtml(c.label)}</button>`
          ).join('')}
        </div>
      </div>

      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" id="btn-prev-prob" ${idx <= 0 ? 'disabled style="opacity:.45;"' : ''}>← 上一题</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-next-prob" ${idx >= list.length - 1 ? 'disabled style="opacity:.45;"' : ''}>下一题 →</button>
      </div>
    </article>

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
      ${viewState.aiReply ? `<div class="info-box mt-8">${renderRichText(viewState.aiReply)}</div>` : ''}
    </section>
  `;
}

/* ==================== 轨道 2：90 道板书式分步例题 ==================== */
function renderExamplesTrack(container, ctx, gradeMeta, topics, allExamples, headerHtml) {
  const filtered = viewState.chapterId === 'all'
    ? allExamples
    : allExamples.filter((ex) => {
        const ch = getChapterMeta(viewState.chapterId);
        return ex.chapterId === viewState.chapterId || (ch?.topicId && ex.id.startsWith(`${ch.topicId}-`));
      });

  container.innerHTML = `
    ${headerHtml}
    <div class="card" style="padding:10px 12px;">
      <div class="section-hint" style="margin-bottom:8px;">像老师板书一样逐行推导，先自己想一步再点开下一步（共 ${filtered.length} 道）：</div>
      <div class="segment-bar">
        <button type="button" class="chapter-chip ${viewState.chapterId === 'all' ? 'active' : ''}" data-ex-ch="all">全部主题</button>
        ${topics
          .map(
            (t) => `
          <button type="button" class="chapter-chip ${viewState.chapterId === t.chapterId ? 'active' : ''}" data-ex-ch="${escapeHtml(t.chapterId)}">
            ${escapeHtml(t.title)}
          </button>`
          )
          .join('')}
      </div>
    </div>

    ${filtered
      .map((ex, i) => {
        const shown = viewState.exampleOpenSteps[ex.id] || 0;
        const total = ex.steps.length;
        const allOpen = shown >= total;
        const ch = getChapterMeta(ex.chapterId);
        return `
          <article class="card">
            <div class="section-head">
              <span class="badge badge-primary">例 ${i + 1} · ${escapeHtml(ex.book)} · ${escapeHtml(ch?.name || '')}</span>
              <span class="section-hint">${shown}/${total} 步</span>
            </div>
            <div class="info-box" style="font-size:15px;line-height:1.75;">${renderRichText(ex.q)}</div>
            ${renderJuniorPills(ex.juniorRefs)}

            ${shown > 0
              ? `<ol class="step-list mt-12">
                   ${ex.steps.slice(0, shown).map((st) => `<li>${renderRichText(st)}</li>`).join('')}
                 </ol>`
              : ''}

            ${allOpen
              ? `<div class="info-box" style="background:var(--ok-bg);color:var(--ok-text);margin-top:10px;">
                   <strong>标准答案：</strong>${renderRichText(ex.ans)}
                 </div>
                 <div class="info-box">
                   <div class="info-box-title">思想方法</div>
                   <div>${renderRichText(ex.thought)}</div>
                 </div>
                 ${ex.tip
                   ? `<div class="info-box pitfall">
                        <div class="info-box-title">易错点提醒</div>
                        <div>${renderRichText(ex.tip)}</div>
                      </div>`
                   : ''}`
              : ''}

            <div class="btn-row mt-12">
              ${!allOpen
                ? `<button type="button" class="btn btn-primary btn-sm" data-ex-next="${escapeHtml(ex.id)}" data-ex-total="${total}">
                     ${shown === 0 ? '展开第 1 步推导 ›' : `展开第 ${shown + 1} 步 ›`}
                   </button>
                   <button type="button" class="btn btn-soft btn-sm" data-ex-all="${escapeHtml(ex.id)}" data-ex-total="${total}">
                     展开全部步骤
                   </button>`
                : `<button type="button" class="btn btn-outline btn-sm" data-ex-collapse="${escapeHtml(ex.id)}">
                     收起推导 ▲
                   </button>`}
            </div>
          </article>
        `;
      })
      .join('')}
  `;

  bindTopSwitchers(container, ctx);

  container.querySelectorAll('[data-ex-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.chapterId = btn.dataset.exCh;
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-ex-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.exNext;
      const total = Number(btn.dataset.exTotal);
      viewState.exampleOpenSteps[id] = Math.min(total, (viewState.exampleOpenSteps[id] || 0) + 1);
      if (viewState.exampleOpenSteps[id] >= total) store.markExampleViewed(id);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-ex-all]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.exAll;
      viewState.exampleOpenSteps[id] = Number(btn.dataset.exTotal);
      store.markExampleViewed(id);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-ex-collapse]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.exampleOpenSteps[btn.dataset.exCollapse] = 0;
      renderProblemsView(container, ctx);
    });
  });
}

/* ==================== 轨道 3：270 道三星分层刷题 ==================== */
function renderDrillsTrack(container, ctx, state, gradeMeta, topics, allDrills, headerHtml) {
  const byChapter = viewState.chapterId === 'all'
    ? allDrills
    : allDrills.filter((q) => {
        const ch = getChapterMeta(viewState.chapterId);
        return q.chapterId === viewState.chapterId || (ch?.topicId && q.id.startsWith(`${ch.topicId}-`));
      });

  const filtered = byChapter.filter((q) => {
    if (viewState.drillStar === 'wrong') return Boolean(state.drillRecords[q.id]?.wrongActive);
    if (['1', '2', '3'].includes(viewState.drillStar)) return String(q.stars) === viewState.drillStar;
    return true;
  });

  if (!filtered.some((q) => q.id === viewState.currentDrillId)) {
    viewState.currentDrillId = filtered[0]?.id || null;
    resetDrillInput();
  }

  const idx = filtered.findIndex((q) => q.id === viewState.currentDrillId);
  const current = idx >= 0 ? filtered[idx] : null;
  const record = current ? state.drillRecords[current.id] : null;

  container.innerHTML = `
    ${headerHtml}
    <div class="card" style="padding:10px 12px;">
      <div class="segment-bar" style="margin-bottom:8px;">
        ${[
          ['1', '★ 基础题（推荐起步）'],
          ['2', '★★ 中档题'],
          ['3', '★★★ 提升题'],
          ['wrong', '只练错题'],
          ['all', `全部 (${byChapter.length})`]
        ]
          .map(
            ([k, label]) => `
          <button type="button" class="chapter-chip ${viewState.drillStar === k ? 'active' : ''}" data-drill-star="${k}">
            ${escapeHtml(label)}
          </button>`
          )
          .join('')}
      </div>
      <div class="segment-bar">
        <button type="button" class="chapter-chip ${viewState.chapterId === 'all' ? 'active' : ''}" data-drill-ch="all">全部主题</button>
        ${topics
          .map(
            (t) => `
          <button type="button" class="chapter-chip ${viewState.chapterId === t.chapterId ? 'active' : ''}" data-drill-ch="${escapeHtml(t.chapterId)}">
            ${escapeHtml(t.title)}
          </button>`
          )
          .join('')}
      </div>
    </div>

    ${current
      ? renderDrillWorkspace(current, idx, filtered, record)
      : `<div class="card empty-state">
           当前筛选条件下没有练习题。<br>
           <button type="button" class="btn btn-soft btn-sm mt-12" id="btn-reset-drill-filter">显示全部难度题目</button>
         </div>`}
  `;

  bindTopSwitchers(container, ctx);

  container.querySelectorAll('[data-drill-star]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.drillStar = btn.dataset.drillStar;
      viewState.currentDrillId = null;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-drill-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.chapterId = btn.dataset.drillCh;
      viewState.currentDrillId = null;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-reset-drill-filter')?.addEventListener('click', () => {
    viewState.drillStar = 'all';
    viewState.chapterId = 'all';
    renderProblemsView(container, ctx);
  });

  if (!current) return;

  // 题号导航
  container.querySelector('#btn-prev-drill')?.addEventListener('click', () => {
    if (idx > 0) {
      viewState.currentDrillId = filtered[idx - 1].id;
      resetDrillInput();
      renderProblemsView(container, ctx);
    }
  });
  container.querySelector('#btn-next-drill')?.addEventListener('click', () => {
    if (idx < filtered.length - 1) {
      viewState.currentDrillId = filtered[idx + 1].id;
      resetDrillInput();
      renderProblemsView(container, ctx);
    }
  });

  // 单选交互
  container.querySelectorAll('[data-pick-single]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (viewState.drillSubmitted) return;
      const choice = Number(btn.dataset.pickSingle);
      viewState.drillChoice = choice;
      viewState.drillSubmitted = true;
      const isRight = choice === current.ans;
      const res = store.recordDrill(current.id, isRight, isRight ? null : 'no_idea');
      notifyDrillToast(ctx, isRight, res);
      renderProblemsView(container, ctx);
    });
  });

  // 多选交互
  container.querySelectorAll('[data-pick-multi]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (viewState.drillSubmitted) return;
      if (!(viewState.drillChoice instanceof Set)) viewState.drillChoice = new Set();
      const idxOpt = Number(btn.dataset.pickMulti);
      if (viewState.drillChoice.has(idxOpt)) viewState.drillChoice.delete(idxOpt);
      else viewState.drillChoice.add(idxOpt);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-submit-multi')?.addEventListener('click', () => {
    const picked = viewState.drillChoice instanceof Set ? Array.from(viewState.drillChoice).sort((a, b) => a - b) : [];
    if (picked.length === 0) {
      ctx.toast('请至少选 1 个选项再提交');
      return;
    }
    const target = [...(current.ans || [])].sort((a, b) => a - b);
    const isRight = picked.length === target.length && picked.every((v, i) => v === target[i]);
    const isPartial = !isRight && picked.every((v) => target.includes(v));
    viewState.drillSubmitted = true;
    const res = store.recordDrill(current.id, isRight, isRight ? null : 'concept_blur');
    if (isPartial) {
      ctx.toast('少选未选错（新高考给部分分），已记入错题本以便巩固漏项');
    } else {
      notifyDrillToast(ctx, isRight, res);
    }
    renderProblemsView(container, ctx);
  });

  // 填空/解答查看答案 + 自评
  container.querySelector('#btn-reveal-drill')?.addEventListener('click', () => {
    const fillVal = container.querySelector('#drill-fill-input')?.value?.trim();
    if (fillVal !== undefined) viewState.drillChoice = fillVal;
    viewState.drillRevealSolution = true;
    renderProblemsView(container, ctx);
  });

  container.querySelectorAll('[data-self-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isRight = btn.dataset.selfGrade === 'right';
      viewState.drillSubmitted = true;
      const res = store.recordDrill(current.id, isRight, isRight ? null : 'no_idea');
      notifyDrillToast(ctx, isRight, res);
      renderProblemsView(container, ctx);
    });
  });

  // 答错后修改 5 类错因标签
  container.querySelectorAll('[data-set-drill-cause]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.updateDrillCause(current.id, btn.dataset.setDrillCause);
      ctx.toast(`错因已更新为「${CAUSE_MAP[btn.dataset.setDrillCause]?.label || ''}」`);
      renderProblemsView(container, ctx);
    });
  });
}

function notifyDrillToast(ctx, isRight, res) {
  if (isRight) {
    if (res.cleared) ctx.toast('太棒了！连续答对 2 次，已从错题本消除');
    else if (res.wasWrong && res.wrongActive) ctx.toast('答对 1 次！再做对 1 次即可移出错题本');
    else ctx.toast('答对了！');
  } else {
    ctx.toast('已收录进错题本，顺手选一下错因更利于提分');
  }
}

function renderDrillWorkspace(q, idx, list, record) {
  const ch = getChapterMeta(q.chapterId);
  let statusBadge = `<span class="section-hint">${idx + 1}/${list.length}</span>`;
  if (record) {
    if (!record.wrongActive && record.right) statusBadge = '<span class="badge badge-ok">已掌握</span>';
    else if (record.wrongActive && record.consecutiveCorrect === 1) statusBadge = '<span class="badge badge-warn">错题 · 再对 1 次消除</span>';
    else if (record.wrongActive) statusBadge = `<span class="badge badge-err">错题：${escapeHtml(CAUSE_MAP[record.cause]?.label || '待攻克')}</span>`;
  }

  let bodyInteractive = '';
  if (q.type === 1) {
    bodyInteractive = `
      <div class="opt-list">
        ${(q.opts || [])
          .map((opt, i) => {
            let cls = '';
            if (viewState.drillSubmitted) {
              if (i === q.ans) cls = 'correct';
              else if (i === viewState.drillChoice) cls = 'wrong';
            }
            return `
              <button type="button" class="opt-btn ${cls}" data-pick-single="${i}">
                <span class="opt-key">${OPT_KEYS[i] || i + 1}</span>
                <span>${renderRichText(opt)}</span>
              </button>`;
          })
          .join('')}
      </div>
    `;
  } else if (q.type === 2) {
    const picked = viewState.drillChoice instanceof Set ? viewState.drillChoice : new Set();
    const ansSet = new Set(q.ans || []);
    bodyInteractive = `
      <div class="section-hint mt-8">多选题：可点选多个选项（新高考少选未选错给部分分）</div>
      <div class="opt-list">
        ${(q.opts || [])
          .map((opt, i) => {
            let cls = picked.has(i) ? 'selected' : '';
            if (viewState.drillSubmitted) {
              if (ansSet.has(i)) cls = 'correct';
              else if (picked.has(i)) cls = 'wrong';
            }
            return `
              <button type="button" class="opt-btn ${cls}" data-pick-multi="${i}">
                <span class="opt-key">${OPT_KEYS[i] || i + 1}</span>
                <span>${renderRichText(opt)}</span>
              </button>`;
          })
          .join('')}
      </div>
      ${!viewState.drillSubmitted
        ? '<button type="button" class="btn btn-primary btn-block mt-12" id="btn-submit-multi">提交多选答案</button>'
        : ''}
    `;
  } else if (q.type === 3) {
    bodyInteractive = `
      <div class="mt-12">
        <input id="drill-fill-input" class="field-input" type="text" placeholder="先在草稿纸上算出来，或把结果填在这里…" value="${escapeHtml(typeof viewState.drillChoice === 'string' ? viewState.drillChoice : '')}" ${viewState.drillRevealSolution ? 'disabled' : ''}>
        ${!viewState.drillRevealSolution
          ? '<button type="button" class="btn btn-primary btn-block mt-8" id="btn-reveal-drill">核对参考答案与解析</button>'
          : ''}
      </div>
    `;
  } else {
    bodyInteractive = `
      ${!viewState.drillRevealSolution
        ? '<button type="button" class="btn btn-primary btn-block mt-12" id="btn-reveal-drill">先在草稿纸写思路，点我核对分步解答</button>'
        : ''}
    `;
  }

  const showSolution = viewState.drillSubmitted || viewState.drillRevealSolution;
  const needSelfGrade = (q.type === 3 || q.type === 4) && viewState.drillRevealSolution && !viewState.drillSubmitted;
  const showCausePicker = viewState.drillSubmitted && record?.wrongActive;

  return `
    <article class="card">
      <div class="section-head">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="star-badge star-${q.stars}">${STAR_LABEL[q.stars] || '★ 基础'}</span>
          <span class="badge badge-primary">${QTYPE_LABEL[q.type] || '练习'}</span>
          <span class="badge badge-muted">${escapeHtml(ch?.name || q.book)}</span>
        </div>
        ${statusBadge}
      </div>

      <div class="info-box" style="font-size:15px;line-height:1.75;">
        ${renderRichText(q.q)}
      </div>

      ${bodyInteractive}

      ${showSolution
        ? `<div class="mt-12">
             ${q.steps?.length
               ? `<ol class="step-list">${q.steps.map((s) => `<li>${renderRichText(s)}</li>`).join('')}</ol>`
               : ''}
             ${q.type === 3
               ? `<div class="info-box" style="background:var(--ok-bg);color:var(--ok-text);"><strong>参考答案：</strong>${renderRichText(q.ansDisplay || '')}</div>`
               : q.type === 4
                 ? `<div class="info-box" style="background:var(--ok-bg);color:var(--ok-text);"><strong>参考答案：</strong>${renderRichText(q.ans || '')}</div>`
                 : ''}
             ${q.exp
               ? `<div class="info-box">
                    <div class="info-box-title">解析思路</div>
                    <div>${renderRichText(q.exp)}</div>
                  </div>`
               : ''}
             ${q.thought
               ? `<div class="info-box">
                    <div class="info-box-title">思想方法</div>
                    <div>${renderRichText(q.thought)}</div>
                  </div>`
               : ''}
             ${q.tip
               ? `<div class="info-box pitfall">
                    <div class="info-box-title">防错提醒</div>
                    <div>${renderRichText(q.tip)}</div>
                  </div>`
               : ''}
             ${renderJuniorPills(q.juniorRefs)}
           </div>`
        : ''}

      ${needSelfGrade
        ? `<div class="btn-row mt-12">
             <button type="button" class="btn btn-primary btn-sm" data-self-grade="right">✓ 我做对了</button>
             <button type="button" class="btn btn-outline btn-sm" data-self-grade="wrong" style="color:var(--err-text);">✗ 没做对，记入错题本</button>
           </div>`
        : ''}

      ${showCausePicker
        ? `<div class="info-box mt-12">
             <div class="info-box-title">点选本题错因（帮你生成精准薄弱诊断）</div>
             <div class="btn-row mt-8">
               ${ERROR_CAUSES.map(
                 (c) => `<button type="button" class="btn btn-sm ${record.cause === c.id ? 'btn-primary' : 'btn-outline'}" data-set-drill-cause="${c.id}">${escapeHtml(c.label)}</button>`
               ).join('')}
             </div>
           </div>`
        : ''}

      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" id="btn-prev-drill" ${idx <= 0 ? 'disabled style="opacity:.45;"' : ''}>← 上一题</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-next-drill" ${idx >= list.length - 1 ? 'disabled style="opacity:.45;"' : ''}>下一题 →</button>
      </div>
    </article>
  `;
}
