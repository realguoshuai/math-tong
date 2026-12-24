/**
 * 「公式」视图（v1.3.0）：顶部 1 行紧凑控制条 + 底部筛选抽屉 + 精学卡片 / 公式拼积木 / 18主题交互图解 / 8节初中数形微课
 */

import { getCatalog, getChapterMeta, getHighschoolLessonByFormula, getHighschoolLessons, getJuniorLessonByRef, getJuniorLessons, getJuniorList, loadGradeData } from '../data-loader.js';
import { checkFormulaPuzzle, escapeHtml, renderDisplayMath, renderRichText } from '../math-render.js';
import { icon } from '../components/icons.js';
import { renderJuniorPills } from '../components/junior-drawer.js';
import { mountPlotWidget } from '../components/plots.js';
import { burstConfetti, sfx } from '../components/sfx.js';
import { store } from '../store.js';

const viewState = {
  gradeOrJunior: null,
  chapterId: 'all',
  mode: 'study', // 'study' | 'puzzle' | 'concept'
  juniorTab: 'lessons', // 'lessons' | 'cards'
  juniorCat: 'all', // 'all' | 'algebra' | 'function' | 'geometry'
  hsBook: 'all', // 'all' | '必修一' | '必修二'
  filterOpen: false,
  puzzleBanks: new Map(), // formulaId -> shuffled pieces
  puzzlePicked: new Map(), // formulaId -> number[]
  puzzleResult: new Map(), // formulaId -> 'ok' | 'err'
  expandedConceptIds: new Set()
};

function shuffleDeterministic(id, items) {
  if (viewState.puzzleBanks.has(id)) return viewState.puzzleBanks.get(id);
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  viewState.puzzleBanks.set(id, arr);
  return arr;
}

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
    viewState.hsBook = 'all';
    if (params.gradeId !== 'junior') store.setActiveGrade(params.gradeId);
  } else if (!viewState.gradeOrJunior) {
    viewState.gradeOrJunior = state.activeGrade || 'g1';
  } else if (viewState.gradeOrJunior !== 'junior' && state.activeGrade && viewState.gradeOrJunior !== state.activeGrade) {
    viewState.gradeOrJunior = state.activeGrade;
    viewState.chapterId = 'all';
    viewState.hsBook = 'all';
  }

  if (params.mode && ['study', 'puzzle', 'concept'].includes(params.mode)) {
    viewState.mode = params.mode;
  }
  if (params.juniorTab && ['lessons', 'cards'].includes(params.juniorTab)) {
    viewState.juniorTab = params.juniorTab;
  }

  const isJunior = viewState.gradeOrJunior === 'junior';
  const gradeMeta = isJunior
    ? catalog.grades[0]
    : (catalog.grades.find((g) => g.id === viewState.gradeOrJunior) || catalog.grades[0]);

  const { formulas, topics } = await loadGradeData(gradeMeta.id);

  if (params.formulaId) {
    const target = formulas.find((f) => f.id === params.formulaId);
    if (target) {
      viewState.chapterId = target.chapterId;
      if (viewState.mode === 'concept') viewState.mode = 'study';
    }
  }
  if (params.topicId) {
    const targetTopic = topics.find((t) => t.id === params.topicId);
    if (targetTopic) {
      viewState.chapterId = targetTopic.chapterId;
      viewState.mode = 'concept';
      viewState.expandedConceptIds.add(targetTopic.id);
    }
  }

  const gradeHsLessons = isJunior ? [] : getHighschoolLessons(gradeMeta.id);
  const hasTopics = !isJunior && (topics.length > 0 || gradeHsLessons.length > 0);
  if (!hasTopics && viewState.mode === 'concept') viewState.mode = 'study';

  const currentChapter = viewState.chapterId === 'all' ? null : getChapterMeta(viewState.chapterId);
  const juniorLessons = getJuniorLessons();
  const juniorClearedCount = juniorLessons.filter((l) => state.juniorLessonsCleared?.[l.id]).length;
  const scopeLabel = isJunior
    ? `初中筑基 · 互动微课 (${juniorClearedCount}/${juniorLessons.length}) & 速查卡 (12)`
    : `${gradeMeta.label} · ${currentChapter ? currentChapter.name : '全部章节'}`;

  let contentHtml = '';
  if (isJunior) {
    if (viewState.juniorTab === 'lessons') {
      const catCounts = {
        all: juniorLessons.length,
        algebra: juniorLessons.filter((l) => l.category === 'algebra').length,
        function: juniorLessons.filter((l) => l.category === 'function').length,
        geometry: juniorLessons.filter((l) => l.category === 'geometry').length
      };
      const visibleLessons = viewState.juniorCat === 'all'
        ? juniorLessons
        : juniorLessons.filter((l) => l.category === viewState.juniorCat);
      contentHtml = `
        <div class="card card-compact" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-weight:700;font-size:14.5px;">2 分钟初中数形互动微课（全 ${juniorLessons.length} 节）</div>
            <div class="section-hint">每次只看 2 句话 + 拖一下图就懂，彻底补齐初中地基</div>
          </div>
          <span class="badge badge-ok num">${juniorClearedCount}/${juniorLessons.length}</span>
        </div>
        <div class="segment-bar">
          <button type="button" class="chapter-chip ${viewState.juniorCat === 'all' ? 'active' : ''}" data-j-cat="all">全部 (${catCounts.all})</button>
          <button type="button" class="chapter-chip ${viewState.juniorCat === 'algebra' ? 'active' : ''}" data-j-cat="algebra">数与代数 (${catCounts.algebra})</button>
          <button type="button" class="chapter-chip ${viewState.juniorCat === 'function' ? 'active' : ''}" data-j-cat="function">函数与图像 (${catCounts.function})</button>
          <button type="button" class="chapter-chip ${viewState.juniorCat === 'geometry' ? 'active' : ''}" data-j-cat="geometry">几何与图形 (${catCounts.geometry})</button>
        </div>
        ${visibleLessons
          .map((l) => {
            const cleared = Boolean(state.juniorLessonsCleared?.[l.id]);
            return `
              <article class="card ml-hub-card">
                <div class="section-head">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <span class="ml-order-badge ${cleared ? 'cleared' : ''} num">${cleared ? icon('check', 14) : l.order}</span>
                    <div style="min-width:0;">
                      <h3 class="section-title">${renderRichText(l.title)}</h3>
                      <div class="section-hint">${renderRichText(l.subtitle)}</div>
                    </div>
                  </div>
                  <span class="badge ${cleared ? 'badge-ok' : 'badge-junior'}">${cleared ? '已通关' : escapeHtml(l.duration)}</span>
                </div>
                <div class="ml-fixes-tag mt-8">
                  ${icon('bolt', 13)} 治好高中痛点：${escapeHtml(l.fixesHighSchool)}
                </div>
                <button type="button" class="btn ${cleared ? 'btn-soft' : 'btn-primary'} btn-sm btn-block mt-12" data-open-junior-lesson="${escapeHtml(l.id)}">
                  ${icon(cleared ? 'checkCircle' : 'play', 15)}
                  ${cleared ? '已拿稳 · 再玩一遍复习' : '开始 2 分钟互动微课'}
                </button>
              </article>
            `;
          })
          .join('')}
      `;
    } else {
      const juniors = getJuniorList();
      contentHtml = juniors
        .map((card) => {
          const lesson = getJuniorLessonByRef(card.id);
          const cleared = lesson ? Boolean(state.juniorLessonsCleared?.[lesson.id]) : false;
          return `
            <article class="card">
              <div class="section-head">
                <h3 class="section-title">${escapeHtml(card.title)}</h3>
                <span class="badge badge-junior">${escapeHtml(card.tag)}</span>
              </div>
              ${renderDisplayMath(card.formula)}
              <div class="detail-stack">
                <div class="detail-item"><div class="info-box-title">一句话记死</div>${renderRichText(card.plainRule)}</div>
                <div class="detail-item"><div class="info-box-title">10 秒小例子</div>${renderRichText(card.microExample)}</div>
                <div class="detail-item pitfall"><div class="info-box-title" style="color:var(--err-text);">防踩坑提醒</div>${renderRichText(card.pitfall)}</div>
              </div>
              ${lesson
                ? `<button type="button" class="btn ${cleared ? 'btn-soft' : 'btn-primary'} btn-sm btn-block mt-12" data-open-junior-lesson="${escapeHtml(lesson.id)}">
                     ${icon(cleared ? 'checkCircle' : 'play', 15)}
                     ${cleared ? '已通关互动微课 · 再玩一遍' : `用 2 分钟互动图看懂「${renderRichText(lesson.title)}」`}
                   </button>`
                : ''}
            </article>
          `;
        })
        .join('');
    }
  } else if (viewState.mode === 'concept') {
    const hsLessons = getHighschoolLessons(gradeMeta.id);
    const hsBooks = [...new Set(hsLessons.map((l) => l.book).filter(Boolean))];
    const byChapterHs = viewState.chapterId === 'all'
      ? hsLessons
      : hsLessons.filter((l) => l.chapterId === viewState.chapterId);
    const filteredHsLessons = viewState.chapterId === 'all' && viewState.hsBook !== 'all'
      ? byChapterHs.filter((l) => l.book === viewState.hsBook)
      : byChapterHs;
    const hsClearedCount = hsLessons.filter((l) => state.highschoolLessonsCleared?.[l.id]).length;
    const hsBlockHtml = byChapterHs.length > 0
      ? `<div class="card card-compact" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
           <div>
             <div style="font-weight:700;font-size:14.5px;">${escapeHtml(gradeMeta.label)} · ${hsLessons.length} 大拦路虎 2 分钟微课</div>
             <div class="section-hint">点图涂色 + 拖滑杆看清本质，覆盖必修一/二全部核心主线</div>
           </div>
           <span class="badge badge-primary num">${hsClearedCount}/${hsLessons.length}</span>
         </div>
         ${viewState.chapterId === 'all' && hsBooks.length > 1
           ? `<div class="segment-bar">
                <button type="button" class="chapter-chip ${viewState.hsBook === 'all' ? 'active' : ''}" data-hs-book="all">全部 (${hsLessons.length})</button>
                ${hsBooks
                  .map(
                    (bk) => `<button type="button" class="chapter-chip ${viewState.hsBook === bk ? 'active' : ''}" data-hs-book="${escapeHtml(bk)}">${escapeHtml(bk)} (${hsLessons.filter((l) => l.book === bk).length})</button>`
                  )
                  .join('')}
              </div>`
           : ''}
         ${filteredHsLessons
           .map((l) => {
             const cleared = Boolean(state.highschoolLessonsCleared?.[l.id]);
             return `
               <article class="card ml-hub-card hs-lesson-card">
                 <div class="section-head">
                   <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                     <span class="ml-order-badge ${cleared ? 'cleared' : ''} num">${cleared ? icon('check', 14) : l.order}</span>
                     <div style="min-width:0;">
                       <h3 class="section-title">${renderRichText(l.title)}</h3>
                       <div class="section-hint">${renderRichText(l.subtitle)}</div>
                     </div>
                   </div>
                   <span class="badge ${cleared ? 'badge-ok' : 'badge-primary'}">${cleared ? '已通关' : escapeHtml(l.tag)}</span>
                 </div>
                 <div class="ml-fixes-tag mt-8">
                   ${icon('bolt', 13)} 直击考点：${renderRichText(l.fixesHighSchool)}
                 </div>
                 <button type="button" class="btn ${cleared ? 'btn-soft' : 'btn-primary'} btn-sm btn-block mt-12" data-open-highschool-lesson="${escapeHtml(l.id)}">
                   ${icon(cleared ? 'checkCircle' : 'play', 15)}
                   ${cleared ? '已拿下 · 再玩一遍巩固' : '开始 2 分钟互动微课'}
                 </button>
               </article>
             `;
           })
           .join('')}`
      : '';

    const marblesDone = Object.values(state.marblesCleared || {}).filter(Boolean).length;
    const marbleBannerHtml = `
      <div class="ml-drawer-banner">
        <div class="ml-drawer-banner-text">
          <div style="font-weight:700;font-size:14px;display:flex;align-items:center;gap:6px;">
            ${icon('compass', 16)} 函数弹珠 (${marblesDone}/6) & 3D 建系
          </div>
          <div class="section-hint">2D 物理滑道摸透函数 + 3D 单指旋转读空间坐标</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-open-marbleslides">弹珠</button>
          <button type="button" class="btn btn-soft btn-sm" id="btn-open-solid-3d">3D</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-open-graph-plotter">画图</button>
        </div>
      </div>
    `;

    const filteredTopics = viewState.chapterId === 'all'
      ? topics
      : topics.filter((t) => t.chapterId === viewState.chapterId || (currentChapter?.topicId && t.id === currentChapter.topicId));
    contentHtml = filteredTopics.length === 0 && !hsBlockHtml
      ? marbleBannerHtml + '<div class="card empty-state">该章节暂未配置概念图解。</div>'
      : marbleBannerHtml + hsBlockHtml + filteredTopics.map((t) => renderTopicConceptCard(t, state.conceptLearned?.[t.id])).join('');
  } else {
    const filteredFormulas = viewState.chapterId === 'all'
      ? formulas
      : formulas.filter((f) => f.chapterId === viewState.chapterId);
    contentHtml = filteredFormulas.length === 0
      ? `<div class="card empty-state">
           本章节公式精学卡持续扩充中。<br>
           ${hasTopics ? '<button type="button" class="btn btn-soft btn-sm mt-12" id="btn-jump-concept">先看本章核心概念与交互图解 →</button>' : ''}
         </div>`
      : filteredFormulas.map((f) => (viewState.mode === 'puzzle' ? renderPuzzleCard(f, state.formulaProgress[f.id]) : renderFormulaCard(f, state.formulaProgress[f.id]))).join('');
  }

  container.innerHTML = `
    <div class="compact-toolbar">
      ${isJunior
        ? `<div class="seg-pills">
             <button type="button" class="seg-pill ${viewState.juniorTab === 'lessons' ? 'active' : ''}" data-j-tab="lessons">互动微课 (${juniorLessons.length})</button>
             <button type="button" class="seg-pill ${viewState.juniorTab === 'cards' ? 'active' : ''}" data-j-tab="cards">15秒速查 (12)</button>
           </div>`
        : `<div class="seg-pills">
             <button type="button" class="seg-pill ${viewState.mode === 'study' ? 'active' : ''}" data-f-mode="study">精学</button>
             <button type="button" class="seg-pill ${viewState.mode === 'puzzle' ? 'active' : ''}" data-f-mode="puzzle">拼积木</button>
             ${hasTopics ? `<button type="button" class="seg-pill ${viewState.mode === 'concept' ? 'active' : ''}" data-f-mode="concept">交互图解</button>` : ''}
           </div>`}
      <button type="button" class="filter-trigger" id="btn-open-f-filter">
        ${icon('sliders', 15)} 筛选
      </button>
    </div>

    <div class="active-filter-bar">
      <span>${escapeHtml(scopeLabel)}</span>
      ${viewState.chapterId !== 'all' || isJunior
        ? '<button type="button" style="color:var(--primary);font-weight:600;" id="btn-clear-f-filter">重置</button>'
        : ''}
    </div>

    ${contentHtml}

    ${viewState.filterOpen ? renderFilterDrawer(catalog, viewState.gradeOrJunior, gradeMeta, viewState.chapterId) : ''}
  `;

  container.querySelectorAll('[data-plot-preset]').forEach((box) => {
    mountPlotWidget(box, box.dataset.plotPreset);
  });

  container.querySelectorAll('[data-f-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      if (isJunior) viewState.gradeOrJunior = gradeMeta.id;
      viewState.mode = btn.dataset.fMode;
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-j-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.juniorTab = btn.dataset.jTab;
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-j-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.juniorCat = btn.dataset.jCat;
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-hs-book]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.hsBook = btn.dataset.hsBook;
      renderFormulasView(container, ctx);
    });
  });

  container.querySelector('#btn-open-f-filter')?.addEventListener('click', () => {
    sfx.tap();
    viewState.filterOpen = true;
    renderFormulasView(container, ctx);
  });

  container.querySelector('#btn-clear-f-filter')?.addEventListener('click', () => {
    sfx.tap();
    if (isJunior) viewState.gradeOrJunior = 'g1';
    viewState.chapterId = 'all';
    renderFormulasView(container, ctx);
  });

  container.querySelector('#btn-jump-concept')?.addEventListener('click', () => {
    sfx.tap();
    viewState.mode = 'concept';
    renderFormulasView(container, ctx);
  });

  container.querySelector('#btn-open-marbleslides')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openMarbleslides();
  });

  container.querySelector('#btn-open-solid-3d')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openSolid3D();
  });

  container.querySelector('#btn-open-graph-plotter')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openGraphPlotter();
  });

  // 底部筛选抽屉事件
  container.querySelector('#f-filter-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'f-filter-backdrop') {
      viewState.filterOpen = false;
      renderFormulasView(container, ctx);
    }
  });
  container.querySelector('#btn-close-f-filter')?.addEventListener('click', () => {
    viewState.filterOpen = false;
    renderFormulasView(container, ctx);
  });
  container.querySelectorAll('[data-drawer-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      const target = btn.dataset.drawerGrade;
      viewState.gradeOrJunior = target;
      viewState.chapterId = 'all';
      viewState.hsBook = 'all';
      if (target !== 'junior') store.setActiveGrade(target);
      else viewState.filterOpen = false;
      renderFormulasView(container, ctx);
    });
  });
  container.querySelectorAll('[data-drawer-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.chapterId = btn.dataset.drawerCh;
      viewState.filterOpen = false;
      renderFormulasView(container, ctx);
    });
  });

  // 拼积木交互
  container.querySelectorAll('[data-pz-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pzId;
      const idx = Number(btn.dataset.pzPick);
      const maxLen = Number(btn.dataset.pzMax);
      const cur = viewState.puzzlePicked.get(id) || [];
      if (cur.length < maxLen && !cur.includes(idx)) {
        sfx.tap();
        cur.push(idx);
        viewState.puzzlePicked.set(id, cur);
        viewState.puzzleResult.delete(id);
        renderFormulasView(container, ctx);
      }
    });
  });

  container.querySelectorAll('[data-pz-unpick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pzId;
      const slotIdx = Number(btn.dataset.pzUnpick);
      const cur = viewState.puzzlePicked.get(id) || [];
      sfx.tap();
      cur.splice(slotIdx, 1);
      viewState.puzzlePicked.set(id, cur);
      viewState.puzzleResult.delete(id);
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-pz-reset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pzReset;
      sfx.tap();
      viewState.puzzlePicked.set(id, []);
      viewState.puzzleResult.delete(id);
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-pz-check]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pzCheck;
      const card = formulas.find((f) => f.id === id);
      if (!card?.puzzle) return;
      const bank = viewState.puzzleBanks.get(id) || [];
      const picked = viewState.puzzlePicked.get(id) || [];
      const pickedTexts = picked.map((bIdx) => bank[bIdx]);
      const ok = checkFormulaPuzzle(card.puzzle, pickedTexts);
      viewState.puzzleResult.set(id, ok ? 'ok' : 'err');
      if (ok) {
        store.markFormula(id, 'mastered');
        sfx.correct();
        burstConfetti();
        ctx.toast('拼对啦！已记为「秒会」');
      } else {
        store.markFormula(id, 'fuzzy');
        sfx.wrong();
        ctx.toast('顺序或积木块不对，看看原公式再拼一次');
      }
      renderFormulasView(container, ctx);
    });
  });

  // 精学卡片打分
  container.querySelectorAll('[data-mark-formula]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { markFormula, markStatus } = btn.dataset;
      store.markFormula(markFormula, markStatus);
      if (markStatus === 'mastered') sfx.correct();
      else sfx.tap();
      const tips = {
        mastered: '已记为「秒会」，4 天后再巩固',
        fuzzy: '已记为「模糊」，明天优先安排复习',
        forgot: '已记为「忘了」，稍后优先重现'
      };
      ctx.toast(tips[markStatus] || '已记录');
      renderFormulasView(container, ctx);
    });
  });

  // 概念与去刷题按钮
  container.querySelectorAll('[data-mark-concept]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.markConceptLearned(btn.dataset.markConcept);
      sfx.correct();
      ctx.toast('已标记掌握本节概念！');
      renderFormulasView(container, ctx);
    });
  });

  container.querySelectorAll('[data-go-topic-practice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      ctx.navigate('problems', {
        gradeId: btn.dataset.goGrade,
        chapterId: btn.dataset.goChapter,
        track: btn.dataset.goTrack || 'drills'
      });
    });
  });

  if (params.formulaId) {
    const targetEl = container.querySelector(`[data-formula-card="${CSS.escape(params.formulaId)}"]`);
    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function renderFilterDrawer(catalog, gradeOrJunior, gradeMeta, chapterId) {
  return `
    <div class="drawer-backdrop" id="f-filter-backdrop">
      <div class="drawer-sheet">
        <div class="drawer-handle"></div>
        <div class="drawer-header">
          <div>
            <span class="badge badge-primary">筛选范围</span>
            <h3 class="drawer-title">选择学段与章节</h3>
          </div>
          <button type="button" class="close-btn" id="btn-close-f-filter">${icon('x', 16)}</button>
        </div>
        <div class="drawer-body">
          <div>
            <div class="field-label">学段</div>
            <div class="learner-chip-row">
              ${catalog.grades
                .map(
                  (g) => `<button type="button" class="learner-chip ${gradeOrJunior === g.id ? 'active' : ''}" data-drawer-grade="${escapeHtml(g.id)}">${escapeHtml(g.label)}</button>`
                )
                .join('')}
              <button type="button" class="learner-chip ${gradeOrJunior === 'junior' ? 'active' : ''}" data-drawer-grade="junior">初中微课与急救箱</button>
            </div>
          </div>
          ${gradeOrJunior !== 'junior'
            ? `<div>
                 <div class="field-label">章节（${escapeHtml(gradeMeta.label)}）</div>
                 <div class="learner-chip-row">
                   <button type="button" class="learner-chip ${chapterId === 'all' ? 'active' : ''}" data-drawer-ch="all">全部章节</button>
                   ${gradeMeta.chapters
                     .map(
                       (ch) => `<button type="button" class="learner-chip ${chapterId === ch.id ? 'active' : ''}" data-drawer-ch="${escapeHtml(ch.id)}">${escapeHtml(ch.name)}</button>`
                     )
                     .join('')}
                 </div>
               </div>`
            : ''}
        </div>
      </div>
    </div>
  `;
}

function renderPuzzleCard(f, progress) {
  const ch = getChapterMeta(f.chapterId);
  const st = statusMeta(progress);
  const pz = f.puzzle;
  if (!pz) return renderFormulaCard(f, progress);

  const bank = shuffleDeterministic(f.id, [...pz.answer, ...pz.distractors]);
  const picked = viewState.puzzlePicked.get(f.id) || [];
  const res = viewState.puzzleResult.get(f.id);

  return `
    <article class="card" data-formula-card="${escapeHtml(f.id)}">
      <div class="section-head">
        <div>
          <span class="badge badge-primary">${escapeHtml(f.book)} · ${escapeHtml(ch?.name || '')}</span>
          <h3 class="section-title mt-8">${escapeHtml(f.title)}</h3>
        </div>
        <span class="badge ${st.cls}">${st.text}</span>
      </div>

      <p class="mt-8 mb-0" style="font-size:14.5px;font-weight:600;">${renderRichText(pz.prompt)}</p>

      <div class="puzzle-slots">
        ${Array.from({ length: pz.answer.length })
          .map((_, i) => {
            const bIdx = picked[i];
            const piece = bIdx !== undefined ? bank[bIdx] : null;
            const cls = res ? res : piece ? '' : 'empty';
            return `<button type="button" class="puzzle-slot ${cls}" data-pz-id="${escapeHtml(f.id)}" data-pz-unpick="${i}" ${!piece ? 'disabled' : ''}>${piece ? renderRichText(piece) : `空位 ${i + 1}`}</button>`;
          })
          .join('')}
      </div>

      <div class="puzzle-bank">
        ${bank
          .map((piece, idx) => {
            const used = picked.includes(idx);
            return `<button type="button" class="puzzle-chip ${used ? 'used' : ''}" data-pz-id="${escapeHtml(f.id)}" data-pz-pick="${idx}" data-pz-max="${pz.answer.length}">${renderRichText(piece)}</button>`;
          })
          .join('')}
      </div>

      ${res === 'ok'
        ? `<div class="feedback-banner ok mt-12"><strong>拼对了！</strong>${renderDisplayMath(f.formula)}</div>`
        : res === 'err'
          ? `<div class="feedback-banner err mt-12"><strong>差一点！</strong>正确拼法：${renderRichText(pz.answer.join('  →  '))}${renderDisplayMath(f.formula)}</div>`
          : ''}

      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" data-pz-reset="${escapeHtml(f.id)}">${icon('undo', 14)} 重拼</button>
        <button type="button" class="btn btn-primary btn-sm" data-pz-check="${escapeHtml(f.id)}" ${picked.length < pz.answer.length ? 'disabled style="opacity:.45;"' : ''}>
          ${icon('check', 15)} 核对答案
        </button>
      </div>
      ${renderJuniorPills(f.juniorRefs)}
    </article>
  `;
}

function renderFormulaCard(f, progress) {
  const ch = getChapterMeta(f.chapterId);
  const st = statusMeta(progress);
  const hsLesson = getHighschoolLessonByFormula(f.id);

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

      <div class="detail-stack">
        <div class="detail-item">
          <div class="info-box-title">触发信号（看到什么词想到它）</div>
          <div>${renderRichText(f.trigger)}</div>
        </div>
        <div class="detail-item">
          <div class="info-box-title">人话记忆口诀</div>
          <div>${renderRichText(f.mnemonic)}</div>
        </div>
        ${f.variants ? `<div class="detail-item"><div class="info-box-title">常见变形</div><div>${renderRichText(f.variants)}</div></div>` : ''}
        <div class="detail-item pitfall">
          <div class="info-box-title" style="color:var(--err-text);">高频踩坑点</div>
          <div>${renderRichText(f.pitfall)}</div>
        </div>
      </div>

      ${hsLesson
        ? `<button type="button" class="btn btn-soft btn-sm btn-block mt-12" data-open-highschool-lesson="${escapeHtml(hsLesson.id)}">
             ${icon('play', 14)} 2 分钟互动微课：${renderRichText(hsLesson.title)}
           </button>`
        : ''}

      ${renderJuniorPills(f.juniorRefs)}

      <div class="btn-row mt-12">
        <button type="button" class="btn btn-outline btn-sm" data-mark-formula="${escapeHtml(f.id)}" data-mark-status="forgot">忘了</button>
        <button type="button" class="btn btn-outline btn-sm" data-mark-formula="${escapeHtml(f.id)}" data-mark-status="fuzzy">模糊</button>
        <button type="button" class="btn btn-primary btn-sm" data-mark-formula="${escapeHtml(f.id)}" data-mark-status="mastered">秒会</button>
      </div>
    </article>
  `;
}

function renderTopicConceptCard(topic, learned) {
  const hasWidget = Boolean(topic.concept?.widget);
  return `
    <article class="card" data-topic-card="${escapeHtml(topic.id)}">
      <div class="section-head">
        <div>
          <span class="badge badge-primary">${escapeHtml(topic.book)} · ${hasWidget ? '动态实验' : '概念图解'}</span>
          <h3 class="section-title mt-8">${escapeHtml(topic.title)}</h3>
          <div class="section-hint">${escapeHtml(topic.term || '')}</div>
        </div>
        ${learned ? '<span class="badge badge-ok">已理解</span>' : '<span class="badge badge-muted">未标记</span>'}
      </div>

      ${hasWidget
        ? `<div class="plot-card mt-12">
             <div class="plot-card-head">
               <span class="info-box-title mb-0">${escapeHtml(topic.concept.widget.title)}</span>
               <span class="badge badge-primary">可拖滑杆</span>
             </div>
             <div data-plot-preset="${escapeHtml(topic.concept.widget.preset)}"></div>
             <div class="plot-caption">${renderRichText(topic.concept.widget.caption)}</div>
           </div>`
        : topic.concept?.svg
          ? `<div class="plot-card mt-12">
               <div class="plot-card-head">
                 <span class="info-box-title mb-0">概念结构图解</span>
                 <span class="badge badge-muted">离线矢量图</span>
               </div>
               <div class="static-svg-wrap">${topic.concept.svg}</div>
             </div>`
          : ''}

      <div class="detail-stack">
        ${(topic.concept?.def || []).map((p) => `<div class="detail-item">${renderRichText(p)}</div>`).join('')}
      </div>

      ${(topic.concept?.fun || []).length > 0
        ? `<div class="info-box mt-12" style="background:var(--junior-bg);">
             <div class="info-box-title" style="color:var(--junior-text);">趣味角（帮大脑加深记忆）</div>
             ${topic.concept.fun.map((f) => `<div class="mt-8" style="font-size:13.5px;">${renderRichText(f)}</div>`).join('')}
           </div>`
        : ''}

      ${renderJuniorPills(topic.juniorRefs)}

      <div class="btn-row mt-12">
        <button type="button" class="btn ${learned ? 'btn-soft' : 'btn-primary'} btn-sm" data-mark-concept="${escapeHtml(topic.id)}">
          ${learned ? '已理解概念' : '标记已理解'}
        </button>
        <button type="button" class="btn btn-outline btn-sm" data-go-topic-practice="${escapeHtml(topic.id)}" data-go-grade="${escapeHtml(topic.grade)}" data-go-chapter="${escapeHtml(topic.chapterId)}" data-go-track="examples">
          例题 (${topic.examples?.length || 0})
        </button>
        <button type="button" class="btn btn-outline btn-sm" data-go-topic-practice="${escapeHtml(topic.id)}" data-go-grade="${escapeHtml(topic.grade)}" data-go-chapter="${escapeHtml(topic.chapterId)}" data-go-track="drills">
          刷题 (${topic.drills?.length || 0})
        </button>
      </div>
    </article>
  `;
}
