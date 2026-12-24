/**
 * 「刷思路」视图（v1.9.0）：顶部 1 行极简控制条 + 底部筛选抽屉 + 立体做题舞台 + 新高考Ⅰ卷真题实战 + 2格血条 KO 动效
 */

import { askCoach, isAiReady } from '../ai-coach.js';
import { getCatalog, getChapterMeta, getFormulaById, getGaokaoReal, getHighschoolLessonById, getJuniorById, loadAllGrades, loadGradeData } from '../data-loader.js';
import { bindMathKeypad, checkMathAnswer, renderMathKeypadHtml } from '../math-eval.js';
import { escapeHtml, renderDisplayMath, renderRichText } from '../math-render.js';
import { icon } from '../components/icons.js';
import { renderJuniorPills } from '../components/junior-drawer.js';
import { burstConfetti, sfx } from '../components/sfx.js';
import { hasVariantForChapter } from '../components/variant-gen.js';
import { CAUSE_MAP, ERROR_CAUSES, store } from '../store.js';

const viewState = {
  gradeId: null,
  track: 'scaffold', // 'scaffold' | 'examples' | 'drills' | 'real'
  chapterId: 'all',
  filterOpen: false,
  scaffoldFilter: 'all',
  currentProblemId: null,
  unlockedStep: 0,
  aiReply: '',
  aiLoading: false,
  exampleOpenSteps: {},
  drillStar: '1',
  currentDrillId: null,
  realYear: 'all', // 'all' | '2025' | '2024' | '2023'
  realType: 'all', // 'all' | '1' | '2' | '3' | '4' | 'wrong'
  currentRealId: null,
  drillChoice: null,
  drillSubmitted: false,
  drillRevealSolution: false,
  fillAutoStatus: null, // 'right' | 'wrong' | 'manual' | null
  essayCheckedSteps: new Set()
};

const OPT_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];
const QTYPE_LABEL = { 1: '单选', 2: '多选', 3: '填空', 4: '解答' };
const STAR_LABEL = { 1: '★ 基础', 2: '★★ 中档', 3: '★★★ 提升' };
const REAL_TIER_CLS = { '稳拿送分': 'badge-ok', '中档保分': 'badge-warn', '大题必拿': 'badge-junior' };

export async function renderProblemsView(container, ctx, params = {}) {
  const state = store.getState();
  const catalog = getCatalog();

  await loadAllGrades();

  if (params.gradeId) {
    if (viewState.gradeId !== params.gradeId) {
      viewState.chapterId = 'all';
      viewState.currentProblemId = null;
      viewState.currentDrillId = null;
      viewState.unlockedStep = 0;
      if (params.gradeId === 'g3' && !params.track && !params.problemId) viewState.track = 'real';
    }
    viewState.gradeId = params.gradeId;
    store.setActiveGrade(params.gradeId);
  } else if (!viewState.gradeId || (state.activeGrade && viewState.gradeId !== state.activeGrade)) {
    viewState.gradeId = state.activeGrade || 'g1';
    viewState.chapterId = 'all';
    viewState.currentProblemId = null;
    viewState.currentDrillId = null;
    viewState.unlockedStep = 0;
    if (viewState.gradeId === 'g3' && !params.track && !params.problemId) viewState.track = 'real';
  }

  if (params.track && ['scaffold', 'examples', 'drills', 'real'].includes(params.track)) {
    viewState.track = params.track;
  }
  if (params.chapterId !== undefined) {
    viewState.chapterId = params.chapterId || 'all';
  }
  if (params.onlyWrong) {
    viewState.scaffoldFilter = 'wrong';
    viewState.drillStar = 'wrong';
    viewState.realType = 'wrong';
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
  if (params.realId) {
    viewState.track = 'real';
    viewState.realYear = 'all';
    viewState.realType = 'all';
    viewState.currentRealId = params.realId;
    resetDrillInput();
  }

  const gradeMeta = catalog.grades.find((g) => g.id === viewState.gradeId) || catalog.grades[0];
  const { problems, topics } = await loadGradeData(gradeMeta.id);

  const allGradeExamples = topics.flatMap((t) => t.examples || []);
  const allGradeDrills = topics.flatMap((t) => t.drills || []);
  const hasTopics = topics.length > 0;
  if (!hasTopics && (viewState.track === 'examples' || viewState.track === 'drills')) {
    viewState.track = 'real';
  }

  const chMeta = viewState.chapterId === 'all' ? null : getChapterMeta(viewState.chapterId);
  const diffLabel = viewState.track === 'scaffold'
    ? ({ all: '全部难度', wrong: '仅错题', L1: 'L1 直套', L2: 'L2 变式', L3: 'L3 新高考' }[viewState.scaffoldFilter] || '全部')
    : viewState.track === 'drills'
      ? ({ all: '全部难度', wrong: '仅错题', '1': '★ 基础', '2': '★★ 中档', '3': '★★★ 提升' }[viewState.drillStar] || '全部')
      : viewState.track === 'real'
        ? `${viewState.realYear === 'all' ? '2023–2025' : `${viewState.realYear} 卷`} · ${({ all: '全部题型', '1': '单选', '2': '多选', '3': '填空', '4': '解答', wrong: '仅错题' }[viewState.realType] || '全部')}`
        : '分步推导';

  const segPillsHtml = hasTopics
    ? `
        <button type="button" class="seg-pill ${viewState.track === 'scaffold' ? 'active' : ''}" data-switch-track="scaffold">三步破题</button>
        <button type="button" class="seg-pill ${viewState.track === 'examples' ? 'active' : ''}" data-switch-track="examples">板书例题</button>
        <button type="button" class="seg-pill ${viewState.track === 'drills' ? 'active' : ''}" data-switch-track="drills">三星刷题</button>
        <button type="button" class="seg-pill ${viewState.track === 'real' ? 'active' : ''}" data-switch-track="real">高考真题</button>
      `
    : `
        <button type="button" class="seg-pill ${viewState.track === 'real' ? 'active' : ''}" data-switch-track="real">高考真题</button>
        <button type="button" class="seg-pill ${viewState.track === 'scaffold' ? 'active' : ''}" data-switch-track="scaffold">三步破题</button>
      `;

  const filterBarText = viewState.track === 'real'
    ? `新高考Ⅰ卷 · ${diffLabel}`
    : `${gradeMeta.label} · ${diffLabel}${chMeta ? ` · ${chMeta.name}` : ''}`;

  const topChromeHtml = `
    <div class="compact-toolbar">
      <div class="seg-pills">${segPillsHtml}</div>
      <button type="button" class="filter-trigger" id="btn-open-p-filter">
        ${icon('sliders', 15)} 筛选
      </button>
    </div>

    <div class="active-filter-bar">
      <span>${escapeHtml(filterBarText)}</span>
      <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
        <button type="button" class="inline-action-link" id="btn-open-scratchpad">${icon('pen', 13)} 草稿纸</button>
        <button type="button" class="inline-action-link" id="btn-quick-smartscore">${icon('flame', 13)} 熟练度</button>
        <button type="button" style="color:var(--primary);font-weight:600;" id="btn-quick-blitz">60 秒排雷 ›</button>
      </div>
    </div>
  `;

  if (viewState.track === 'real') {
    renderRealTrack(container, ctx, state, catalog, gradeMeta, topics, getGaokaoReal(), topChromeHtml);
    return;
  }

  if (viewState.track === 'examples') {
    renderExamplesTrack(container, ctx, catalog, gradeMeta, topics, allGradeExamples, topChromeHtml);
    return;
  }

  if (viewState.track === 'drills') {
    renderDrillsTrack(container, ctx, state, catalog, gradeMeta, topics, allGradeDrills, topChromeHtml);
    return;
  }

  renderScaffoldTrack(container, ctx, state, catalog, gradeMeta, topics, problems, topChromeHtml);
}

function resetDrillInput() {
  viewState.drillChoice = null;
  viewState.drillSubmitted = false;
  viewState.drillRevealSolution = false;
  viewState.fillAutoStatus = null;
  viewState.essayCheckedSteps = new Set();
}

function renderFilterSheet(catalog, gradeMeta, topics) {
  if (!viewState.filterOpen) return '';
  return `
    <div class="drawer-backdrop" id="p-filter-backdrop">
      <div class="drawer-sheet">
        <div class="drawer-handle"></div>
        <div class="drawer-header">
          <div>
            <span class="badge badge-primary">刷题筛选</span>
            <h3 class="drawer-title">学段 · 难度 · 主题</h3>
          </div>
          <button type="button" class="close-btn" id="btn-close-p-filter">${icon('x', 16)}</button>
        </div>
        <div class="drawer-body">
          <div>
            <div class="field-label">学段</div>
            <div class="learner-chip-row">
              ${catalog.grades
                .map(
                  (g) => `<button type="button" class="learner-chip ${g.id === gradeMeta.id ? 'active' : ''}" data-prob-grade="${escapeHtml(g.id)}">${escapeHtml(g.label)}</button>`
                )
                .join('')}
            </div>
          </div>

          ${viewState.track === 'scaffold'
            ? `<div>
                 <div class="field-label">难度与状态</div>
                 <div class="learner-chip-row">
                   ${[['all', '全部'], ['wrong', '只练错题'], ['L1', 'L1 直套'], ['L2', 'L2 变式'], ['L3', 'L3 新高考']]
                     .map(([k, lb]) => `<button type="button" class="learner-chip ${viewState.scaffoldFilter === k ? 'active' : ''}" data-prob-filter="${k}">${lb}</button>`)
                     .join('')}
                 </div>
               </div>`
            : ''}

          ${viewState.track === 'drills'
            ? `<div>
                 <div class="field-label">星级难度</div>
                 <div class="learner-chip-row">
                   ${[['1', '★ 基础题（推荐）'], ['2', '★★ 中档题'], ['3', '★★★ 提升题'], ['wrong', '只练错题'], ['all', '全部题目']]
                     .map(([k, lb]) => `<button type="button" class="learner-chip ${viewState.drillStar === k ? 'active' : ''}" data-drill-star="${k}">${lb}</button>`)
                     .join('')}
                 </div>
               </div>`
            : ''}

          ${viewState.track === 'real'
            ? `<div>
                 <div class="field-label">真题年份（新高考Ⅰ卷）</div>
                 <div class="learner-chip-row">
                   ${[['all', '全部年份'], ['2025', '2025 卷'], ['2024', '2024 卷'], ['2023', '2023 卷']]
                     .map(([k, lb]) => `<button type="button" class="learner-chip ${viewState.realYear === k ? 'active' : ''}" data-real-year="${k}">${lb}</button>`)
                     .join('')}
                 </div>
               </div>
               <div>
                 <div class="field-label">题型与状态</div>
                 <div class="learner-chip-row">
                   ${[['all', '全部题型'], ['1', '单选 (5分)'], ['2', '多选 (6分)'], ['3', '填空 (5分)'], ['4', '解答 (大题)'], ['wrong', '只练错题']]
                     .map(([k, lb]) => `<button type="button" class="learner-chip ${viewState.realType === k ? 'active' : ''}" data-real-type="${k}">${lb}</button>`)
                     .join('')}
                 </div>
               </div>`
            : ''}

          ${topics.length > 0 && viewState.track !== 'scaffold' && viewState.track !== 'real'
            ? `<div>
                 <div class="field-label">按主题筛选（${escapeHtml(gradeMeta.label)}）</div>
                 <div class="learner-chip-row">
                   <button type="button" class="learner-chip ${viewState.chapterId === 'all' ? 'active' : ''}" data-p-ch="all">全部主题</button>
                   ${topics
                     .map((t) => `<button type="button" class="learner-chip ${viewState.chapterId === t.chapterId ? 'active' : ''}" data-p-ch="${escapeHtml(t.chapterId)}">${escapeHtml(t.title)}</button>`)
                     .join('')}
                 </div>
               </div>`
            : ''}
        </div>
      </div>
    </div>
  `;
}

function bindChromeEvents(container, ctx, gradeMeta) {
  container.querySelectorAll('[data-switch-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.track = btn.dataset.switchTrack;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-open-p-filter')?.addEventListener('click', () => {
    sfx.tap();
    viewState.filterOpen = true;
    renderProblemsView(container, ctx);
  });

  container.querySelector('#btn-open-scratchpad')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openScratchpad();
  });

  container.querySelector('#btn-quick-smartscore')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openSmartScore({ gradeId: gradeMeta.id });
  });

  container.querySelector('#btn-quick-blitz')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openTrapBlitz(gradeMeta.id);
  });

  container.querySelectorAll('[data-open-variant]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      ctx.openVariant({ chapterId: btn.dataset.openVariant });
    });
  });

  container.querySelectorAll('[data-open-variant-ko]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      ctx.openVariant({
        chapterId: btn.dataset.variantCh,
        sourceDrillId: btn.dataset.openVariantKo,
        koMode: true
      });
    });
  });

  container.querySelector('#p-filter-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'p-filter-backdrop') {
      viewState.filterOpen = false;
      renderProblemsView(container, ctx);
    }
  });
  container.querySelector('#btn-close-p-filter')?.addEventListener('click', () => {
    viewState.filterOpen = false;
    renderProblemsView(container, ctx);
  });

  container.querySelectorAll('[data-prob-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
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

  container.querySelectorAll('[data-prob-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.scaffoldFilter = btn.dataset.probFilter;
      viewState.currentProblemId = null;
      viewState.unlockedStep = 0;
      viewState.filterOpen = false;
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-drill-star]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.drillStar = btn.dataset.drillStar;
      viewState.currentDrillId = null;
      viewState.filterOpen = false;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-p-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.chapterId = btn.dataset.pCh;
      viewState.currentDrillId = null;
      viewState.filterOpen = false;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-real-year]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.realYear = btn.dataset.realYear;
      viewState.currentRealId = null;
      viewState.filterOpen = false;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-real-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.realType = btn.dataset.realType;
      viewState.currentRealId = null;
      viewState.filterOpen = false;
      resetDrillInput();
      renderProblemsView(container, ctx);
    });
  });
}

function renderBossHearts(record) {
  if (!record?.wrongActive) return '';
  const hp = record.consecutiveCorrect === 1 ? 1 : 2;
  return `
    <span class="hp-hearts" title="错题 Boss 血条：还需连对 ${hp} 次 KO">
      <span class="hp-heart">${icon('heartFill', 15)}</span>
      <span class="hp-heart ${hp < 2 ? 'lost' : ''}">${icon('heartFill', 15)}</span>
    </span>
  `;
}

/* ==================== 轨道 1：三步破题脚手架 ==================== */
function renderScaffoldTrack(container, ctx, state, catalog, gradeMeta, topics, problems, topChromeHtml) {
  const filtered = problems.filter((p) => {
    if (viewState.scaffoldFilter === 'wrong') return Boolean(state.problemRecords[p.id]?.wrongActive);
    if (['L1', 'L2', 'L3'].includes(viewState.scaffoldFilter)) return p.level === viewState.scaffoldFilter;
    return true;
  });

  if (!filtered.some((p) => p.id === viewState.currentProblemId)) {
    viewState.currentProblemId = filtered[0]?.id || null;
    viewState.unlockedStep = 0;
    viewState.aiReply = '';
  }

  const idx = filtered.findIndex((p) => p.id === viewState.currentProblemId);
  const current = idx >= 0 ? filtered[idx] : null;
  const record = current ? state.problemRecords[current.id] : null;

  container.innerHTML = `
    ${topChromeHtml}
    ${current
      ? renderScaffoldWorkspace(current, idx, filtered, record)
      : `<div class="card empty-state">
           当前筛选条件下没有题目。<br>
           <button type="button" class="btn btn-soft btn-sm mt-12" id="btn-reset-filter">显示全部题目</button>
         </div>`}
    ${renderFilterSheet(catalog, gradeMeta, topics)}
  `;

  bindChromeEvents(container, ctx, gradeMeta);

  container.querySelector('#btn-reset-filter')?.addEventListener('click', () => {
    viewState.scaffoldFilter = 'all';
    renderProblemsView(container, ctx);
  });

  if (!current) return;

  container.querySelector('#btn-prev-prob')?.addEventListener('click', () => {
    if (idx > 0) {
      sfx.tap();
      viewState.currentProblemId = filtered[idx - 1].id;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      renderProblemsView(container, ctx);
    }
  });

  container.querySelector('#btn-next-prob')?.addEventListener('click', () => {
    if (idx < filtered.length - 1) {
      sfx.tap();
      viewState.currentProblemId = filtered[idx + 1].id;
      viewState.unlockedStep = 0;
      viewState.aiReply = '';
      renderProblemsView(container, ctx);
    }
  });

  container.querySelectorAll('[data-unlock-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.unlockedStep = Math.max(viewState.unlockedStep, Number(btn.dataset.unlockStep));
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-record-result]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const result = btn.dataset.recordResult;
      const res = store.recordProblem(current.id, result, viewState.unlockedStep);
      if (result === 'solved') {
        if (res.cleared) {
          sfx.ko();
          burstConfetti();
          ctx.toast('KO！连续 2 次独立拿下，已移出错题本！');
        } else if (res.wasWrong && res.wrongActive) {
          sfx.correct();
          ctx.toast('打掉 1 格血！再独立拿下 1 次即可 KO 消除');
        } else {
          sfx.correct();
          ctx.toast('独立拿下！手感真棒');
        }
      } else {
        sfx.wrong();
        ctx.toast(`已记入错题 Boss（${CAUSE_MAP[result]?.label || '错题'}），2 格血待消灭`);
      }
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-open-ai-scaffold')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openAiDrawer({
      topic: current.title,
      q: current.stem,
      exp: current.step3_solve?.steps?.join('；') || ''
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
      const res = await askCoach({ problem: current, unlockedStep: viewState.unlockedStep, userQuestion: q, relatedFormulas, relatedJunior });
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

  return `
    <article class="card">
      <div class="section-head">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge badge-primary">${escapeHtml(prob.levelLabel)}</span>
          <span class="badge badge-muted">${escapeHtml(ch?.name || '')}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          ${renderBossHearts(record)}
          <span class="section-hint num">${idx + 1}/${list.length}</span>
        </div>
      </div>

      <h2 class="section-title">${renderRichText(prob.title)}</h2>
      <div style="font-size:15.5px;line-height:1.75;margin-top:8px;">
        ${renderRichText(prob.stem)}
      </div>

      <div class="scaffold-stack">
        <div class="scaffold-step ${step >= 1 ? 'unlocked' : ''}">
          <button type="button" class="scaffold-trigger" data-unlock-step="1">
            <span>① 翻译题干（找条件信号）</span>
            <span>${step >= 1 ? '已展开' : '点我提示 ›'}</span>
          </button>
          ${step >= 1
            ? `<div class="scaffold-body">
                 <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
                   ${prob.step1_decode.keywords.map((kw) => `<span class="badge badge-primary">${renderRichText(kw)}</span>`).join('')}
                 </div>
                 <div>${renderRichText(prob.step1_decode.translation)}</div>
               </div>`
            : ''}
        </div>

        <div class="scaffold-step ${step >= 2 ? 'unlocked' : ''}">
          <button type="button" class="scaffold-trigger" data-unlock-step="2">
            <span>② 召唤公式（思路桥梁）</span>
            <span>${step >= 2 ? '已展开' : '点我提示 ›'}</span>
          </button>
          ${step >= 2
            ? `<div class="scaffold-body">
                 <div>${renderRichText(prob.step2_formulas.bridgeTip)}</div>
                 ${formulaCards.map((fc) => `<div class="ref-formula-card"><div class="info-box-title">${escapeHtml(fc.title)}</div>${renderDisplayMath(fc.formula)}</div>`).join('')}
                 ${renderJuniorPills(prob.step2_formulas.juniorRefs)}
               </div>`
            : ''}
        </div>

        <div class="scaffold-step ${step >= 3 ? 'unlocked' : ''}">
          <button type="button" class="scaffold-trigger" data-unlock-step="3">
            <span>③ 分步拆解与答案自查</span>
            <span>${step >= 3 ? '已展开' : '查看解析 ›'}</span>
          </button>
          ${step >= 3
            ? `<div class="scaffold-body">
                 <ol class="step-list">${prob.step3_solve.steps.map((s) => `<li>${renderRichText(s)}</li>`).join('')}</ol>
                 <div class="feedback-banner ok mt-12"><strong>标准答案：</strong>${renderRichText(prob.step3_solve.answer)}</div>
                 <div class="detail-item pitfall mt-8"><div class="info-box-title" style="color:var(--err-text);">考场防错自查</div>${renderRichText(prob.step3_solve.checkTip)}</div>
               </div>`
            : ''}
        </div>
      </div>

      <div class="mt-12">
        <div class="section-hint" style="margin-bottom:8px;">做完归因（错题需连对 2 次打空血条）：</div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary btn-sm" data-record-result="solved">${icon('check', 15)} 独立拿下</button>
          ${ERROR_CAUSES.map((c) => `<button type="button" class="btn btn-outline btn-sm" data-record-result="${c.id}">${escapeHtml(c.label)}</button>`).join('')}
        </div>
      </div>

      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" id="btn-prev-prob" ${idx <= 0 ? 'disabled style="opacity:.45;"' : ''}>← 上一题</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-open-ai-scaffold">${icon('sparkles', 14)} 问 AI</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-next-prob" ${idx >= list.length - 1 ? 'disabled style="opacity:.45;"' : ''}>下一题 →</button>
      </div>
    </article>

    ${isAiReady()
      ? `<section class="card card-compact">
           <div class="section-head">
             <h3 class="section-title" style="font-size:14.5px;">AI 思路追问</h3>
             <span class="badge badge-ok">已连接</span>
           </div>
           <div style="display:flex;gap:8px;">
             <input id="ai-question-input" class="field-input" type="text" placeholder="哪一步看不懂？例如：为什么这里要变号？">
             <button type="button" class="btn btn-soft btn-sm" id="btn-ask-ai" style="flex-shrink:0;" ${viewState.aiLoading ? 'disabled' : ''}>
               ${viewState.aiLoading ? '思考中…' : '问助教'}
             </button>
           </div>
           ${viewState.aiReply ? `<div class="info-box mt-8">${renderRichText(viewState.aiReply)}</div>` : ''}
         </section>`
      : ''}
  `;
}

/* ==================== 轨道 2：90 道板书分步例题 ==================== */
function renderExamplesTrack(container, ctx, catalog, gradeMeta, topics, allExamples, topChromeHtml) {
  const filtered = viewState.chapterId === 'all'
    ? allExamples
    : allExamples.filter((ex) => {
        const ch = getChapterMeta(viewState.chapterId);
        return ex.chapterId === viewState.chapterId || (ch?.topicId && ex.id.startsWith(`${ch.topicId}-`));
      });

  container.innerHTML = `
    ${topChromeHtml}
    ${filtered
      .map((ex, i) => {
        const shown = viewState.exampleOpenSteps[ex.id] || 0;
        const total = ex.steps.length;
        const allOpen = shown >= total;
        const ch = getChapterMeta(ex.chapterId);
        return `
          <article class="card">
            <div class="section-head">
              <span class="badge badge-primary">例 ${i + 1} · ${escapeHtml(ch?.name || ex.book)}</span>
              <span class="section-hint num">${shown}/${total} 步</span>
            </div>
            <div style="font-size:15px;line-height:1.75;">${renderRichText(ex.q)}</div>
            ${renderJuniorPills(ex.juniorRefs)}
            ${shown > 0 ? `<ol class="step-list mt-12">${ex.steps.slice(0, shown).map((st) => `<li>${renderRichText(st)}</li>`).join('')}</ol>` : ''}
            ${allOpen
              ? `<div class="feedback-banner ok mt-12"><strong>标准答案：</strong>${renderRichText(ex.ans)}</div>
                 <div class="detail-stack">
                   <div class="detail-item"><div class="info-box-title">思想方法</div>${renderRichText(ex.thought)}</div>
                   ${ex.tip ? `<div class="detail-item pitfall"><div class="info-box-title" style="color:var(--err-text);">易错点</div>${renderRichText(ex.tip)}</div>` : ''}
                 </div>`
              : ''}
            <div class="btn-row mt-12">
              ${!allOpen
                ? `<button type="button" class="btn btn-primary btn-sm" data-ex-next="${escapeHtml(ex.id)}" data-ex-total="${total}">${shown === 0 ? '展开第 1 步 ›' : `展开第 ${shown + 1} 步 ›`}</button>
                   <button type="button" class="btn btn-soft btn-sm" data-ex-all="${escapeHtml(ex.id)}" data-ex-total="${total}">展开全部</button>`
                : `<button type="button" class="btn btn-outline btn-sm" data-ex-collapse="${escapeHtml(ex.id)}">收起推导 ▲</button>`}
            </div>
          </article>`;
      })
      .join('')}
    ${renderFilterSheet(catalog, gradeMeta, topics)}
  `;

  bindChromeEvents(container, ctx, gradeMeta);

  container.querySelectorAll('[data-ex-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      const id = btn.dataset.exNext;
      const total = Number(btn.dataset.exTotal);
      viewState.exampleOpenSteps[id] = Math.min(total, (viewState.exampleOpenSteps[id] || 0) + 1);
      if (viewState.exampleOpenSteps[id] >= total) store.markExampleViewed(id);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-ex-all]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.exampleOpenSteps[btn.dataset.exAll] = Number(btn.dataset.exTotal);
      store.markExampleViewed(btn.dataset.exAll);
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
function renderDrillsTrack(container, ctx, state, catalog, gradeMeta, topics, allDrills, topChromeHtml) {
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
    ${topChromeHtml}
    ${current
      ? renderDrillWorkspace(current, idx, filtered, record)
      : `<div class="card empty-state">
           当前筛选条件下没有题目。<br>
           <button type="button" class="btn btn-soft btn-sm mt-12" id="btn-reset-drill">显示全部题目</button>
         </div>`}
    ${renderFilterSheet(catalog, gradeMeta, topics)}
  `;

  bindChromeEvents(container, ctx, gradeMeta);

  container.querySelector('#btn-reset-drill')?.addEventListener('click', () => {
    viewState.drillStar = 'all';
    viewState.chapterId = 'all';
    renderProblemsView(container, ctx);
  });

  if (!current) return;

  container.querySelector('#btn-prev-drill')?.addEventListener('click', () => {
    if (idx > 0) { sfx.tap(); viewState.currentDrillId = filtered[idx - 1].id; resetDrillInput(); renderProblemsView(container, ctx); }
  });
  container.querySelector('#btn-next-drill')?.addEventListener('click', () => {
    if (idx < filtered.length - 1) { sfx.tap(); viewState.currentDrillId = filtered[idx + 1].id; resetDrillInput(); renderProblemsView(container, ctx); }
  });

  container.querySelectorAll('[data-pick-single]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (viewState.drillSubmitted) return;
      const choice = Number(btn.dataset.pickSingle);
      viewState.drillChoice = choice;
      viewState.drillSubmitted = true;
      const isRight = choice === current.ans;
      const res = store.recordDrill(current.id, isRight, isRight ? null : 'no_idea');
      triggerDrillFeedback(ctx, isRight, res);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-pick-multi]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (viewState.drillSubmitted) return;
      sfx.tap();
      if (!(viewState.drillChoice instanceof Set)) viewState.drillChoice = new Set();
      const i = Number(btn.dataset.pickMulti);
      if (viewState.drillChoice.has(i)) viewState.drillChoice.delete(i);
      else viewState.drillChoice.add(i);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-submit-multi')?.addEventListener('click', () => {
    const picked = viewState.drillChoice instanceof Set ? Array.from(viewState.drillChoice).sort((a, b) => a - b) : [];
    if (picked.length === 0) { ctx.toast('请至少选 1 个选项'); return; }
    const target = [...(current.ans || [])].sort((a, b) => a - b);
    const isRight = picked.length === target.length && picked.every((v, i) => v === target[i]);
    const isPartial = !isRight && picked.every((v) => target.includes(v));
    viewState.drillSubmitted = true;
    const res = store.recordDrill(current.id, isRight, isRight ? null : 'concept_blur');
    if (isPartial) { sfx.tap(); ctx.toast('少选未选错（新高考给部分分），已记入错题巩固'); }
    else triggerDrillFeedback(ctx, isRight, res);
    renderProblemsView(container, ctx);
  });

  container.querySelector('#btn-reveal-drill')?.addEventListener('click', () => {
    const inp = container.querySelector('#drill-fill-input');
    if (current.type === 3 && inp) {
      const fillVal = inp.value.trim();
      viewState.drillChoice = fillVal;
      if (!fillVal) {
        sfx.tap();
        viewState.fillAutoStatus = 'manual';
        viewState.drillRevealSolution = true;
        renderProblemsView(container, ctx);
        return;
      }
      const checked = checkMathAnswer(fillVal, current.ansDisplay || '');
      viewState.fillAutoStatus = checked.status;
      viewState.drillRevealSolution = true;
      if (checked.status === 'right' || checked.status === 'wrong') {
        const isRight = checked.status === 'right';
        viewState.drillSubmitted = true;
        const res = store.recordDrill(current.id, isRight, isRight ? null : 'calc_error');
        triggerDrillFeedback(ctx, isRight, res);
      } else {
        sfx.tap();
      }
      renderProblemsView(container, ctx);
      return;
    }
    sfx.tap();
    viewState.drillRevealSolution = true;
    renderProblemsView(container, ctx);
  });

  bindMathKeypad(container);

  container.querySelectorAll('[data-self-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isRight = btn.dataset.selfGrade === 'right';
      viewState.drillSubmitted = true;
      const res = store.recordDrill(current.id, isRight, isRight ? null : 'no_idea');
      triggerDrillFeedback(ctx, isRight, res);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-set-drill-cause]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      store.updateDrillCause(current.id, btn.dataset.setDrillCause);
      ctx.toast(`错因已更新为「${CAUSE_MAP[btn.dataset.setDrillCause]?.label || ''}」`);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-open-ai-current')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openAiDrawer({
      topic: current.topic || current.book || '',
      q: current.q,
      opts: current.opts,
      ansDisplay: current.ansDisplay || '',
      exp: current.exp || ''
    });
  });

  bindEssayStepChecklist(container, ctx, current);
}

function bindEssayStepChecklist(container, ctx, current) {
  container.querySelectorAll('[data-toggle-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      const stepIdx = Number(btn.dataset.toggleStep);
      if (!(viewState.essayCheckedSteps instanceof Set)) viewState.essayCheckedSteps = new Set();
      if (viewState.essayCheckedSteps.has(stepIdx)) viewState.essayCheckedSteps.delete(stepIdx);
      else viewState.essayCheckedSteps.add(stepIdx);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-check-all-steps')?.addEventListener('click', () => {
    sfx.tap();
    const total = current?.steps?.length || 0;
    if (!(viewState.essayCheckedSteps instanceof Set)) viewState.essayCheckedSteps = new Set();
    if (viewState.essayCheckedSteps.size === total) {
      viewState.essayCheckedSteps.clear();
    } else {
      viewState.essayCheckedSteps = new Set(Array.from({ length: total }, (_, i) => i));
    }
    renderProblemsView(container, ctx);
  });
}

function renderStepsBlock(q, needSelfGrade) {
  if (!q.steps?.length) return '';
  if (q.type === 4 && needSelfGrade) {
    const checked = viewState.essayCheckedSteps instanceof Set ? viewState.essayCheckedSteps : new Set();
    const total = q.steps.length;
    const allChecked = checked.size === total;
    return `
      <div class="step-check-head">
        <span class="section-hint">按高考踩点自查（勾选你自己算出的步骤）：<strong class="num">${checked.size}/${total}</strong></span>
        <button type="button" class="inline-action-link" id="btn-check-all-steps">${allChecked ? '取消全选' : '一键全会'}</button>
      </div>
      <div class="step-check-list">
        ${q.steps
          .map((s, i) => {
            const on = checked.has(i);
            return `
              <button type="button" class="step-check-item ${on ? 'checked' : ''}" data-toggle-step="${i}">
                <span class="step-check-box">${on ? icon('check', 13) : ''}</span>
                <span class="step-check-text">${renderRichText(s)}</span>
              </button>`;
          })
          .join('')}
      </div>`;
  }
  return `<ol class="step-list">${q.steps.map((s) => `<li>${renderRichText(s)}</li>`).join('')}</ol>`;
}

function renderSelfGradeBlock(q, needSelfGrade) {
  if (!needSelfGrade) return '';
  if (q.type === 4 && q.steps?.length) {
    const checkedCount = viewState.essayCheckedSteps instanceof Set ? viewState.essayCheckedSteps.size : 0;
    const total = q.steps.length;
    const allChecked = checkedCount === total;
    return `
      <div class="mt-12">
        <div class="section-hint" style="margin-bottom:8px;">
          ${allChecked
            ? '全部步骤已独立踩点完成，可以直接标记拿下！'
            : `还有 ${total - checkedCount} 步未独立算出，建议记入错题专攻卡壳步`}
        </div>
        <div class="judge-grid">
          <button type="button" class="btn ${allChecked ? 'btn-ok-cta' : 'btn-outline'}" data-self-grade="right">${icon('check', 16)} ${allChecked ? '全部算对 · 拿下' : '标记做对了'}</button>
          <button type="button" class="btn ${allChecked ? 'btn-outline' : 'btn-danger-cta'}" data-self-grade="wrong">${icon('x', 16)} ${allChecked ? '记入错题' : '记入错题（巩固卡壳步）'}</button>
        </div>
      </div>`;
  }
  return `
    <div class="judge-grid">
      <button type="button" class="btn btn-ok-cta" data-self-grade="right">${icon('check', 16)} 做对了</button>
      <button type="button" class="btn btn-danger-cta" data-self-grade="wrong">${icon('x', 16)} 记入错题</button>
    </div>`;
}

function triggerDrillFeedback(ctx, isRight, res) {
  if (isRight) {
    if (res.cleared) { sfx.ko(); burstConfetti(); ctx.toast('KO！连对 2 次，已正式消灭这道错题怪！'); }
    else if (res.wasWrong && res.wrongActive) { sfx.correct(); ctx.toast('打掉 1 格血！再对 1 次即可 KO 消除'); }
    else { sfx.correct(); ctx.toast('答对了！继续下一题'); }
  } else {
    sfx.wrong();
    ctx.toast('已收入错题 Boss（2 格血），顺手选一下错因');
  }
}

function renderDrillWorkspace(q, idx, list, record) {
  const ch = getChapterMeta(q.chapterId);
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
            return `<button type="button" class="opt-btn ${cls}" data-pick-single="${i}"><span class="opt-key">${OPT_KEYS[i] || i + 1}</span><span>${renderRichText(opt)}</span></button>`;
          })
          .join('')}
      </div>`;
  } else if (q.type === 2) {
    const picked = viewState.drillChoice instanceof Set ? viewState.drillChoice : new Set();
    const ansSet = new Set(q.ans || []);
    bodyInteractive = `
      <div class="section-hint mt-8">多选题：可点选多个选项</div>
      <div class="opt-list">
        ${(q.opts || [])
          .map((opt, i) => {
            let cls = picked.has(i) ? 'selected' : '';
            if (viewState.drillSubmitted) {
              if (ansSet.has(i)) cls = 'correct';
              else if (picked.has(i)) cls = 'wrong';
            }
            return `<button type="button" class="opt-btn ${cls}" data-pick-multi="${i}"><span class="opt-key">${OPT_KEYS[i] || i + 1}</span><span>${renderRichText(opt)}</span></button>`;
          })
          .join('')}
      </div>
      ${!viewState.drillSubmitted ? '<button type="button" class="btn btn-cta mt-12" id="btn-submit-multi">提交多选答案</button>' : ''}`;
  } else if (q.type === 3) {
    bodyInteractive = `
      <div class="mt-12">
        <input id="drill-fill-input" class="field-input" type="text" placeholder="输入答案（如 4√2、-1/2、{2,4}、x+y-2=0）" value="${escapeHtml(typeof viewState.drillChoice === 'string' ? viewState.drillChoice : '')}" ${viewState.drillRevealSolution ? 'disabled' : ''}>
        ${!viewState.drillRevealSolution ? renderMathKeypadHtml('drill-fill-input') : ''}
        ${!viewState.drillRevealSolution ? '<button type="button" class="btn btn-cta mt-12" id="btn-reveal-drill">提交填空并自动判分</button>' : ''}
      </div>`;
  } else {
    bodyInteractive = !viewState.drillRevealSolution
      ? '<button type="button" class="btn btn-cta mt-12" id="btn-reveal-drill">核对分步解答与思路</button>'
      : '';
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
        <div style="display:flex;align-items:center;gap:6px;">
          ${renderBossHearts(record)}
          <span class="section-hint num">${idx + 1}/${list.length}</span>
        </div>
      </div>

      <div style="font-size:15.5px;line-height:1.75;margin-top:6px;">${renderRichText(q.q)}</div>

      ${bodyInteractive}

      ${showSolution
        ? `<div class="mt-12">
             ${renderStepsBlock(q, needSelfGrade)}
             ${q.type === 3
               ? `<div class="feedback-banner ${viewState.fillAutoStatus === 'wrong' ? 'err' : 'ok'} mt-8">
                    ${viewState.fillAutoStatus === 'right' ? '<strong>自动判分：答对了！</strong>' : viewState.fillAutoStatus === 'wrong' ? `<strong>自动判分：与标准答案不等价</strong>（你的填写：${escapeHtml(String(viewState.drillChoice || ''))}）<br>` : ''}
                    <strong>参考答案：</strong>${renderRichText(q.ansDisplay || '')}
                  </div>`
               : ''}
             ${q.type === 4 ? `<div class="feedback-banner ok mt-8"><strong>参考答案：</strong>${renderRichText(q.ans || '')}</div>` : ''}
             <div class="detail-stack">
               ${q.exp ? `<div class="detail-item"><div class="info-box-title">解析思路</div>${renderRichText(q.exp)}</div>` : ''}
               ${q.thought ? `<div class="detail-item"><div class="info-box-title">思想方法</div>${renderRichText(q.thought)}</div>` : ''}
               ${q.tip ? `<div class="detail-item pitfall"><div class="info-box-title" style="color:var(--err-text);">防错提醒</div>${renderRichText(q.tip)}</div>` : ''}
             </div>
             ${renderJuniorPills(q.juniorRefs)}
             ${hasVariantForChapter(q.chapterId)
               ? `<div class="btn-row mt-12">
                    ${record?.wrongActive && record.consecutiveCorrect === 1
                      ? `<button type="button" class="btn btn-primary btn-sm" data-open-variant-ko="${escapeHtml(q.id)}" data-variant-ch="${escapeHtml(q.chapterId)}">${icon('refresh', 14)} 做 1 道新数字变式 · 直接 KO</button>`
                      : `<button type="button" class="btn btn-soft btn-sm" data-open-variant="${escapeHtml(q.chapterId)}">${icon('refresh', 14)} 举一反三：换数字再练 1 题</button>`}
                  </div>`
               : ''}
           </div>`
        : ''}

      ${renderSelfGradeBlock(q, needSelfGrade)}

      ${showCausePicker
        ? `<div class="info-box mt-12">
             <div class="info-box-title">点选本题错因（生成精准诊断）</div>
             <div class="btn-row mt-8">
               ${ERROR_CAUSES.map((c) => `<button type="button" class="btn btn-sm ${record.cause === c.id ? 'btn-primary' : 'btn-outline'}" data-set-drill-cause="${c.id}">${escapeHtml(c.label)}</button>`).join('')}
             </div>
           </div>`
        : ''}

      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" id="btn-prev-drill" ${idx <= 0 ? 'disabled style="opacity:.45;"' : ''}>← 上一题</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-open-ai-current">${icon('sparkles', 14)} 问 AI</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-next-drill" ${idx >= list.length - 1 ? 'disabled style="opacity:.45;"' : ''}>下一题 →</button>
      </div>
    </article>
  `;
}

/* ==================== 轨道 4：2023–2025 新高考Ⅰ卷保分真题 ==================== */
function renderRealTrack(container, ctx, state, catalog, gradeMeta, topics, allReal, topChromeHtml) {
  const filtered = allReal.filter((q) => {
    if (viewState.realYear !== 'all' && String(q.year) !== viewState.realYear) return false;
    if (viewState.realType === 'wrong') return Boolean(state.drillRecords[q.id]?.wrongActive);
    if (['1', '2', '3', '4'].includes(viewState.realType)) return String(q.type) === viewState.realType;
    return true;
  });

  if (!filtered.some((q) => q.id === viewState.currentRealId)) {
    viewState.currentRealId = filtered[0]?.id || null;
    resetDrillInput();
  }

  const idx = filtered.findIndex((q) => q.id === viewState.currentRealId);
  const current = idx >= 0 ? filtered[idx] : null;
  const record = current ? state.drillRecords[current.id] : null;

  container.innerHTML = `
    ${topChromeHtml}
    ${current
      ? renderRealWorkspace(current, idx, filtered, record)
      : `<div class="card empty-state">
           当前筛选条件下没有真题。<br>
           <button type="button" class="btn btn-soft btn-sm mt-12" id="btn-reset-real">显示全部 30 道真题</button>
         </div>`}
    ${renderFilterSheet(catalog, gradeMeta, topics)}
  `;

  bindChromeEvents(container, ctx, gradeMeta);

  container.querySelector('#btn-reset-real')?.addEventListener('click', () => {
    viewState.realYear = 'all';
    viewState.realType = 'all';
    renderProblemsView(container, ctx);
  });

  if (!current) return;

  container.querySelector('#btn-prev-real')?.addEventListener('click', () => {
    if (idx > 0) { sfx.tap(); viewState.currentRealId = filtered[idx - 1].id; resetDrillInput(); renderProblemsView(container, ctx); }
  });
  container.querySelector('#btn-next-real')?.addEventListener('click', () => {
    if (idx < filtered.length - 1) { sfx.tap(); viewState.currentRealId = filtered[idx + 1].id; resetDrillInput(); renderProblemsView(container, ctx); }
  });

  container.querySelectorAll('[data-pick-single]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (viewState.drillSubmitted) return;
      const choice = Number(btn.dataset.pickSingle);
      viewState.drillChoice = choice;
      viewState.drillSubmitted = true;
      const isRight = choice === current.ans;
      const res = store.recordDrill(current.id, isRight, isRight ? null : 'no_idea');
      triggerDrillFeedback(ctx, isRight, res);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-pick-multi]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (viewState.drillSubmitted) return;
      sfx.tap();
      if (!(viewState.drillChoice instanceof Set)) viewState.drillChoice = new Set();
      const i = Number(btn.dataset.pickMulti);
      if (viewState.drillChoice.has(i)) viewState.drillChoice.delete(i);
      else viewState.drillChoice.add(i);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelector('#btn-submit-multi')?.addEventListener('click', () => {
    const picked = viewState.drillChoice instanceof Set ? Array.from(viewState.drillChoice).sort((a, b) => a - b) : [];
    if (picked.length === 0) { ctx.toast('请至少选 1 个选项'); return; }
    const target = [...(current.ans || [])].sort((a, b) => a - b);
    const isRight = picked.length === target.length && picked.every((v, i) => v === target[i]);
    const isPartial = !isRight && picked.every((v) => target.includes(v));
    viewState.drillSubmitted = true;
    const res = store.recordDrill(current.id, isRight, isRight ? null : 'concept_blur');
    if (isPartial) { sfx.tap(); ctx.toast('漏选未选错（新高考给部分分，错选 0 分），已记入错题巩固'); }
    else triggerDrillFeedback(ctx, isRight, res);
    renderProblemsView(container, ctx);
  });

  container.querySelector('#btn-reveal-drill')?.addEventListener('click', () => {
    const inp = container.querySelector('#drill-fill-input');
    if (current.type === 3 && inp) {
      const fillVal = inp.value.trim();
      viewState.drillChoice = fillVal;
      if (!fillVal) {
        sfx.tap();
        viewState.fillAutoStatus = 'manual';
        viewState.drillRevealSolution = true;
        renderProblemsView(container, ctx);
        return;
      }
      const checked = checkMathAnswer(fillVal, current.ansDisplay || '');
      viewState.fillAutoStatus = checked.status;
      viewState.drillRevealSolution = true;
      if (checked.status === 'right' || checked.status === 'wrong') {
        const isRight = checked.status === 'right';
        viewState.drillSubmitted = true;
        const res = store.recordDrill(current.id, isRight, isRight ? null : 'calc_error');
        triggerDrillFeedback(ctx, isRight, res);
      } else {
        sfx.tap();
      }
      renderProblemsView(container, ctx);
      return;
    }
    sfx.tap();
    viewState.drillRevealSolution = true;
    renderProblemsView(container, ctx);
  });

  bindMathKeypad(container);

  container.querySelectorAll('[data-self-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isRight = btn.dataset.selfGrade === 'right';
      viewState.drillSubmitted = true;
      const res = store.recordDrill(current.id, isRight, isRight ? null : 'no_idea');
      triggerDrillFeedback(ctx, isRight, res);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-set-drill-cause]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      store.updateDrillCause(current.id, btn.dataset.setDrillCause);
      ctx.toast(`错因已更新为「${CAUSE_MAP[btn.dataset.setDrillCause]?.label || ''}」`);
      renderProblemsView(container, ctx);
    });
  });

  container.querySelectorAll('[data-jump-formula]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      ctx.navigate('formulas', {
        gradeId: btn.dataset.jumpGrade || 'g1',
        formulaId: btn.dataset.jumpFormula,
        mode: 'study'
      });
    });
  });

  container.querySelector('#btn-open-ai-current')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openAiDrawer({
      topic: current.topic || current.book || '',
      q: current.q,
      opts: current.opts,
      ansDisplay: current.ansDisplay || '',
      exp: current.exp || ''
    });
  });

  bindEssayStepChecklist(container, ctx, current);
}

function renderRealWorkspace(q, idx, list, record) {
  const linkedLesson = q.lessonRef ? getHighschoolLessonById(q.lessonRef) : null;
  const linkedFormulas = (q.formulaRefs || []).map(getFormulaById).filter(Boolean);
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
            return `<button type="button" class="opt-btn ${cls}" data-pick-single="${i}"><span class="opt-key">${OPT_KEYS[i] || i + 1}</span><span>${renderRichText(opt)}</span></button>`;
          })
          .join('')}
      </div>`;
  } else if (q.type === 2) {
    const picked = viewState.drillChoice instanceof Set ? viewState.drillChoice : new Set();
    const ansSet = new Set(q.ans || []);
    bodyInteractive = `
      <div class="section-hint mt-8">新高考多选：全对满分，漏选得部分分，错选 0 分</div>
      <div class="opt-list">
        ${(q.opts || [])
          .map((opt, i) => {
            let cls = picked.has(i) ? 'selected' : '';
            if (viewState.drillSubmitted) {
              if (ansSet.has(i)) cls = 'correct';
              else if (picked.has(i)) cls = 'wrong';
            }
            return `<button type="button" class="opt-btn ${cls}" data-pick-multi="${i}"><span class="opt-key">${OPT_KEYS[i] || i + 1}</span><span>${renderRichText(opt)}</span></button>`;
          })
          .join('')}
      </div>
      ${!viewState.drillSubmitted ? '<button type="button" class="btn btn-cta mt-12" id="btn-submit-multi">提交多选答案</button>' : ''}`;
  } else if (q.type === 3) {
    bodyInteractive = `
      <div class="mt-12">
        <input id="drill-fill-input" class="field-input" type="text" placeholder="输入真题答案（如 2、ln2、64）" value="${escapeHtml(typeof viewState.drillChoice === 'string' ? viewState.drillChoice : '')}" ${viewState.drillRevealSolution ? 'disabled' : ''}>
        ${!viewState.drillRevealSolution ? renderMathKeypadHtml('drill-fill-input') : ''}
        ${!viewState.drillRevealSolution ? '<button type="button" class="btn btn-cta mt-12" id="btn-reveal-drill">提交真题填空并自动判分</button>' : ''}
      </div>`;
  } else {
    bodyInteractive = !viewState.drillRevealSolution
      ? '<button type="button" class="btn btn-cta mt-12" id="btn-reveal-drill">核对高考得分步骤</button>'
      : '';
  }

  const tableHtml = q.table
    ? `<div class="guide-table-wrap mt-12">
         <table class="guide-table">
           <thead><tr>${q.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
           <tbody>${q.table.rows.map((r) => `<tr>${r.map((cell) => `<td>${renderRichText(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
         </table>
       </div>`
    : '';

  const showSolution = viewState.drillSubmitted || viewState.drillRevealSolution;
  const needSelfGrade = (q.type === 3 || q.type === 4) && viewState.drillRevealSolution && !viewState.drillSubmitted;
  const showCausePicker = viewState.drillSubmitted && record?.wrongActive;

  return `
    <article class="card">
      <div class="section-head">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge badge-primary">${icon('trophy', 12)} ${escapeHtml(String(q.year))} ${escapeHtml(q.paper)} · ${escapeHtml(q.number)} · ${q.score}分</span>
          <span class="badge ${REAL_TIER_CLS[q.tier] || 'badge-ok'}">${escapeHtml(q.tier)}</span>
          <span class="badge badge-muted">${QTYPE_LABEL[q.type] || '真题'} · ${escapeHtml(q.topic)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          ${renderBossHearts(record)}
          <span class="section-hint num">${idx + 1}/${list.length}</span>
        </div>
      </div>

      <div style="font-size:15.5px;line-height:1.75;margin-top:6px;">${renderRichText(q.q)}</div>
      ${tableHtml}
      ${bodyInteractive}

      ${showSolution
        ? `<div class="mt-12">
             ${renderStepsBlock(q, needSelfGrade)}
             ${q.type === 3
               ? `<div class="feedback-banner ${viewState.fillAutoStatus === 'wrong' ? 'err' : 'ok'} mt-8">
                    ${viewState.fillAutoStatus === 'right' ? '<strong>自动判分：答对了！</strong>' : viewState.fillAutoStatus === 'wrong' ? `<strong>自动判分：与官方答案不等价</strong>（你的填写：${escapeHtml(String(viewState.drillChoice || ''))}）<br>` : ''}
                    <strong>官方参考答案：</strong>${renderRichText(q.ansDisplay || '')}
                  </div>`
               : ''}
             ${q.type === 4 ? `<div class="feedback-banner ok mt-8"><strong>官方参考答案：</strong>${renderRichText(q.ans || '')}</div>` : ''}
             <div class="detail-stack">
               ${q.exp ? `<div class="detail-item"><div class="info-box-title">解析思路</div>${renderRichText(q.exp)}</div>` : ''}
               ${q.thought ? `<div class="detail-item"><div class="info-box-title">破题抓手</div>${renderRichText(q.thought)}</div>` : ''}
               ${q.tip ? `<div class="detail-item pitfall"><div class="info-box-title" style="color:var(--err-text);">考场防错提醒</div>${renderRichText(q.tip)}</div>` : ''}
             </div>
             ${linkedLesson
               ? `<button type="button" class="real-lesson-cta" data-open-highschool-lesson="${escapeHtml(linkedLesson.id)}">
                    <span class="real-lesson-cta-main">
                      ${icon('sparkles', 16)}
                      <span>卡壳？去摸对应微课：${renderRichText(linkedLesson.title)}</span>
                    </span>
                    ${icon('chevronRight', 16)}
                  </button>`
               : ''}
             ${linkedFormulas.length
               ? `<div class="real-formula-row">
                    ${linkedFormulas
                      .map((f) => `<button type="button" class="real-formula-pill" data-jump-formula="${escapeHtml(f.id)}" data-jump-grade="${escapeHtml(f.grade)}">${icon('book', 13)} ${escapeHtml(f.title)}</button>`)
                      .join('')}
                  </div>`
               : ''}
             ${renderJuniorPills(q.juniorRefs)}
             ${hasVariantForChapter(q.chapterId)
               ? `<div class="btn-row mt-12">
                    ${record?.wrongActive && record.consecutiveCorrect === 1
                      ? `<button type="button" class="btn btn-primary btn-sm" data-open-variant-ko="${escapeHtml(q.id)}" data-variant-ch="${escapeHtml(q.chapterId)}">${icon('refresh', 14)} 做 1 道新数字变式 · 直接 KO</button>`
                      : `<button type="button" class="btn btn-soft btn-sm" data-open-variant="${escapeHtml(q.chapterId)}">${icon('refresh', 14)} 举一反三：换数字再练 1 题</button>`}
                  </div>`
               : ''}
           </div>`
        : ''}

      ${renderSelfGradeBlock(q, needSelfGrade)}

      ${showCausePicker
        ? `<div class="info-box mt-12">
             <div class="info-box-title">点选本题错因（生成精准诊断）</div>
             <div class="btn-row mt-8">
               ${ERROR_CAUSES.map((c) => `<button type="button" class="btn btn-sm ${record.cause === c.id ? 'btn-primary' : 'btn-outline'}" data-set-drill-cause="${c.id}">${escapeHtml(c.label)}</button>`).join('')}
             </div>
           </div>`
        : ''}

      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" id="btn-prev-real" ${idx <= 0 ? 'disabled style="opacity:.45;"' : ''}>← 上一题</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-open-ai-current">${icon('sparkles', 14)} 问 AI</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-next-real" ${idx >= list.length - 1 ? 'disabled style="opacity:.45;"' : ''}>下一题 →</button>
      </div>
    </article>
  `;
}
