/**
 * 「今日」首页视图：每日微任务 + 快速直达
 */

import { getCatalog, getChapterMeta, getJuniorList, loadGradeData } from '../data-loader.js';
import { escapeHtml, renderRichText } from '../math-render.js';
import { store } from '../store.js';

const REASON_LABELS = {
  forgot_formula: '公式忘了',
  no_idea: '没思路',
  calc_error: '计算粗心',
  solved: '已拿下'
};

export async function renderTodayView(container, ctx) {
  const state = store.getState();
  const catalog = getCatalog();
  const activeGrade = state.activeGrade || 'g1';
  const gradeMeta = catalog.grades.find((g) => g.id === activeGrade) || catalog.grades[0];
  const { formulas, problems } = await loadGradeData(gradeMeta.id);

  const now = Date.now();
  const dueFormulas = [...formulas]
    .sort((a, b) => {
      const pa = state.formulaProgress[a.id];
      const pb = state.formulaProgress[b.id];
      const score = (p) => {
        if (!p) return 1;
        if (p.status === 'forgot') return -2;
        if (p.nextReviewAt <= now) return -1;
        if (p.status === 'fuzzy') return 0;
        return 2;
      };
      return score(pa) - score(pb);
    })
    .slice(0, 3);

  const recommendedProblems = [...problems]
    .sort((a, b) => {
      const ra = state.problemRecords[a.id];
      const rb = state.problemRecords[b.id];
      const score = (r) => {
        if (r && r.result !== 'solved') return -1;
        if (!r) return 0;
        return 1;
      };
      return score(ra) - score(rb);
    })
    .slice(0, 2);

  const masteredCount = formulas.filter((f) => state.formulaProgress[f.id]?.status === 'mastered').length;
  const solvedCount = problems.filter((p) => state.problemRecords[p.id]?.result === 'solved').length;
  const dailyGoalPct = Math.min(100, Math.round(((state.dailyLog.formulasDone + state.dailyLog.problemsDone) / 5) * 100));

  const quickJuniors = getJuniorList().slice(0, 6);

  container.innerHTML = `
    <section class="card card-hero">
      <div class="section-head">
        <div>
          <div class="muted-on-hero">${escapeHtml(catalog.region)}</div>
          <h2 class="section-title" style="font-size:19px;margin-top:2px;">每天 10 分钟，把基础分稳稳拿住</h2>
        </div>
      </div>
      <div class="stats-grid">
        <div class="stat-box">
          <div class="stat-value">${state.streak.count}</div>
          <div class="stat-label">连续打卡(天)</div>
        </div>
        <div class="stat-box">
          <div class="stat-value">${masteredCount}/${formulas.length}</div>
          <div class="stat-label">${escapeHtml(gradeMeta.label)}公式</div>
        </div>
        <div class="stat-box">
          <div class="stat-value">${solvedCount}/${problems.length}</div>
          <div class="stat-label">${escapeHtml(gradeMeta.label)}破题</div>
        </div>
      </div>
      <div class="mt-12">
        <div style="display:flex;justify-content:space-between;font-size:12px;opacity:.92;">
          <span>今日筑基进度（公式 ${state.dailyLog.formulasDone} · 破题 ${state.dailyLog.problemsDone}）</span>
          <span>${dailyGoalPct}%</span>
        </div>
        <div class="progress-track" style="background:rgba(255,255,255,0.22);">
          <div class="progress-fill" style="width:${dailyGoalPct}%;background:#FBBF24;"></div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="section-head">
        <h2 class="section-title">切换当前学段</h2>
        <span class="section-hint">默认高一优先</span>
      </div>
      <div class="segment-bar">
        ${catalog.grades
          .map(
            (g) => `
          <button type="button" class="segment-btn ${g.id === gradeMeta.id ? 'active' : ''}" data-pick-grade="${escapeHtml(g.id)}">
            ${escapeHtml(g.label)} · ${escapeHtml(g.badge)}
          </button>`
          )
          .join('')}
      </div>
      <p class="section-hint mt-8 mb-0">${escapeHtml(gradeMeta.desc)}</p>
    </section>

    <section class="card">
      <div class="section-head">
        <h2 class="section-title">今日待背公式（先记再刷）</h2>
        <button type="button" class="btn btn-soft btn-sm" id="btn-go-formulas">全部公式 →</button>
      </div>
      <div class="list-stack">
        ${dueFormulas
          .map((f) => {
            const p = state.formulaProgress[f.id];
            const statusBadge = !p
              ? '<span class="badge badge-muted">新学</span>'
              : p.status === 'forgot'
                ? '<span class="badge badge-err">优先复习</span>'
                : p.status === 'fuzzy'
                  ? '<span class="badge badge-warn">待巩固</span>'
                  : '<span class="badge badge-ok">已掌握</span>';
            const ch = getChapterMeta(f.chapterId);
            return `
              <button type="button" class="task-row" data-open-formula="${escapeHtml(f.id)}">
                <div>
                  <div class="task-row-title">${escapeHtml(f.title)}</div>
                  <div class="task-row-sub">${escapeHtml(f.book)} · ${escapeHtml(ch?.name || '')}</div>
                </div>
                ${statusBadge}
              </button>
            `;
          })
          .join('')}
      </div>
    </section>

    <section class="card">
      <div class="section-head">
        <h2 class="section-title">今日破题思路练手</h2>
        <button type="button" class="btn btn-soft btn-sm" id="btn-go-problems">去刷思路 →</button>
      </div>
      <div class="list-stack">
        ${recommendedProblems
          .map((prob) => {
            const rec = state.problemRecords[prob.id];
            const badge = !rec
              ? `<span class="badge badge-primary">${escapeHtml(prob.levelLabel)}</span>`
              : rec.result === 'solved'
                ? '<span class="badge badge-ok">已拿下</span>'
                : `<span class="badge badge-err">${escapeHtml(REASON_LABELS[rec.result] || '待重练')}</span>`;
            return `
              <button type="button" class="task-row" data-open-problem="${escapeHtml(prob.id)}">
                <div>
                  <div class="task-row-title">${escapeHtml(prob.title)}</div>
                  <div class="task-row-sub">${renderRichText(prob.step1_decode.keywords.slice(0, 2).join(' · '))}</div>
                </div>
                ${badge}
              </button>
            `;
          })
          .join('')}
      </div>
    </section>

    <section class="card">
      <div class="section-head">
        <h2 class="section-title">⚡ 初中公式急救箱</h2>
        <button type="button" class="btn btn-junior btn-sm" id="btn-open-all-junior">查看全部 12 张</button>
      </div>
      <p class="section-hint mt-0" style="margin-top:0;">初中公式忘了完全没关系，点开 15 秒速查，随时补地基：</p>
      <div class="junior-pills">
        ${quickJuniors
          .map(
            (j) =>
              `<button type="button" class="junior-pill" data-junior-id="${escapeHtml(j.id)}">⚡ ${escapeHtml(j.title)}</button>`
          )
          .join('')}
      </div>
    </section>
  `;

  container.querySelectorAll('[data-pick-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setActiveGrade(btn.dataset.pickGrade);
      renderTodayView(container, ctx);
    });
  });

  container.querySelector('#btn-go-formulas')?.addEventListener('click', () => {
    ctx.navigate('formulas', { gradeId: gradeMeta.id });
  });

  container.querySelector('#btn-go-problems')?.addEventListener('click', () => {
    ctx.navigate('problems', { gradeId: gradeMeta.id });
  });

  container.querySelector('#btn-open-all-junior')?.addEventListener('click', () => {
    ctx.openJunior(null);
  });

  container.querySelectorAll('[data-open-formula]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.navigate('formulas', { gradeId: gradeMeta.id, formulaId: btn.dataset.openFormula });
    });
  });

  container.querySelectorAll('[data-open-problem]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.navigate('problems', { gradeId: gradeMeta.id, problemId: btn.dataset.openProblem });
    });
  });
}
