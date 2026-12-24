/**
 * 「今日」首页视图（v1.3.0 方向 A：iOS 清爽智学风）
 * 环形提分战力卡 + 唯一立体主 CTA + 2×2 趣味训练宫格 + 初中微课与续学列表
 */

import { getCatalog, getGaokaoReal, getHighschoolLessons, getJuniorLessons, loadGradeLight } from '../data-loader.js';
import { escapeHtml, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from '../components/icons.js';
import { sfx } from '../components/sfx.js';

const LAB_PREVIEW_BY_GRADE = {
  g1: [
    { topicId: 't2', preset: 'quadratic', title: '二次函数图象动态实验室', book: '必修一' },
    { topicId: 't3', preset: 'hook', title: '对勾函数动态实验室', book: '必修一' },
    { topicId: 't4', preset: 'exp_log', title: '指数与对数函数互反实验室', book: '必修一' },
    { topicId: 't5', preset: 'unitcircle', title: '单位圆三角函数实验室', book: '必修一' }
  ],
  g2: [
    { topicId: 't12', preset: 'circle', title: '圆的标准方程实验室', book: '选择性必修一' },
    { topicId: 't13', preset: 'conic', title: '圆锥曲线离心率实验室', book: '选择性必修一' },
    { topicId: 't15', preset: 'derivative', title: '原函数与导函数联动实验室', book: '选择性必修二' }
  ],
  g3: []
};

export async function renderTodayView(container, ctx) {
  const state = store.getState();
  const catalog = getCatalog();
  const activeGrade = state.activeGrade || 'g1';
  const gradeMeta = catalog.grades.find((g) => g.id === activeGrade) || catalog.grades[0];

  const { formulas, problems } = await loadGradeLight(gradeMeta.id);
  const juniorLessons = getJuniorLessons();
  const hsLessons = getHighschoolLessons(gradeMeta.id);

  const { score, target, labsDone, juniorLessonsDone, marblesDone, bestSmartScore } = store.computeBaseScore();
  const revSum = store.getReviewSummary();
  const aiReady = Boolean(state.aiConfig?.enabled && state.aiConfig?.endpoint?.trim() && state.aiConfig?.apiKey?.trim());
  const ringCircumference = 245;
  const scoreRatio = Math.max(0.08, Math.min(1, score / target));
  const dashOffset = Math.round(ringCircumference * (1 - scoreRatio));

  const now = Date.now();
  const dueCount = formulas.filter((f) => {
    const p = state.formulaProgress[f.id];
    return !p || p.status !== 'mastered' || p.nextReviewAt <= now;
  }).length;

  const realList = getGaokaoReal();
  const realDone = realList.filter((r) => state.drillRecords[r.id]?.right && !state.drillRecords[r.id]?.wrongActive).length;
  const nextReal = realList.find((r) => state.drillRecords[r.id]?.wrongActive || !state.drillRecords[r.id]) || realList[0];

  const wrongCount =
    Object.values(state.problemRecords || {}).filter((r) => r?.wrongActive).length +
    Object.values(state.drillRecords || {}).filter((r) => r?.wrongActive).length;

  const nextJuniorLesson = juniorLessons.find((l) => !state.juniorLessonsCleared?.[l.id]) || juniorLessons[0];
  const nextHsLesson = hsLessons.find((l) => !state.highschoolLessonsCleared?.[l.id]) || hsLessons[0] || null;
  const gradeHsCleared = hsLessons.filter((l) => state.highschoolLessonsCleared?.[l.id]).length;
  const gradeShort = gradeMeta.label.slice(0, 2);
  const nextFormula = formulas.find((f) => state.formulaProgress[f.id]?.status !== 'mastered') || formulas[0];
  const gradeLabs = LAB_PREVIEW_BY_GRADE[gradeMeta.id] || [];
  const nextLab = gradeLabs.find((l) => !state.labCleared?.[l.preset]) || gradeLabs[0] || null;
  const nextProblem = problems.find((p) => state.problemRecords[p.id]?.wrongActive || !state.problemRecords[p.id]) || problems[0];

  const todayDone = (state.dailyLog.formulasDone || 0) + (state.dailyLog.problemsDone || 0) + (state.dailyLog.challengeRounds || 0) * 5;
  const isFreshStarter = !state.diagnostic && todayDone === 0 && score <= 50;

  container.innerHTML = `
    <section class="home-hero-head">
      <div>
        <h2 class="home-big-title">今日筑基</h2>
        <div class="home-sub-row">
          <span class="live-dot"></span>
          <span>${escapeHtml(state.activeLearner?.name || '同学A')} · ${escapeHtml(gradeMeta.label)}</span>
        </div>
      </div>
      <div class="segment-bar" style="flex:0 0 auto;max-width:56%;">
        ${catalog.grades
          .map(
            (g) => `
          <button type="button" class="chapter-chip ${g.id === gradeMeta.id ? 'active' : ''}" data-pick-grade="${escapeHtml(g.id)}">
            ${escapeHtml(g.label.replace('必修', '').replace('选修', '').replace('保分', ''))}
          </button>`
          )
          .join('')}
      </div>
    </section>

    <!-- 唯一视觉焦点卡：环形保底提分 + 立体主按钮 -->
    <section class="card">
      <div class="hero-power-top">
        <div class="ring-wrap">
          <svg class="ring-svg" viewBox="0 0 96 96" aria-hidden="true">
            <circle cx="48" cy="48" r="39" class="ring-track"/>
            <circle cx="48" cy="48" r="39" class="ring-arc" stroke-dasharray="${ringCircumference}" stroke-dashoffset="${dashOffset}"/>
          </svg>
          <div class="ring-center">
            <span class="ring-score num">${score}</span>
            <span class="ring-caption">保底/${target}分</span>
          </div>
        </div>
        <div class="hero-meta">
          <span class="badge badge-primary">${isFreshStarter ? '新手第 1 步 · 先找短板' : '河南新高考 · 3 分钟微闯关'}</span>
          <h3 class="hero-headline">${isFreshStarter ? '不确定从哪补起？3 分钟测出你的 4 块薄弱点' : score >= 95 ? '基础盘已稳，继续冲刺中档高分' : `先把 ${escapeHtml(gradeMeta.label)} 拿稳，向 ${target} 分迈进`}</h3>
          <div class="hero-kpis num">
            <span>连学 <strong>${state.streak.count}</strong> 天</span>
            <span>今日已练 <strong>${todayDone}</strong> 项</span>
          </div>
        </div>
      </div>

      ${isFreshStarter
        ? `<button type="button" class="btn btn-cta mt-12" id="btn-start-first-diag">
             ${icon('activity', 18)}
             开始 3 分钟摸底体检（推荐第 1 步）
           </button>
           <button type="button" class="btn btn-soft btn-block btn-sm mt-8" id="btn-start-daily">
             ${icon('play', 15)} 直接玩今日 5 关基础挑战
           </button>`
        : `<button type="button" class="btn btn-cta mt-12" id="btn-start-daily">
             ${icon('play', 18)}
             开始今日 5 关挑战
           </button>`}
    </section>

    <!-- 首屏黄金位：先补地基 · 初中数形微课（无需下滑一眼直达） -->
    ${nextJuniorLesson
      ? `<section class="junior-spotlight">
           <button type="button" class="junior-spotlight-main" data-open-junior-lesson="${escapeHtml(nextJuniorLesson.id)}">
             <span class="row-ic ic-amber">${icon('sparkles', 18)}</span>
             <div class="row-body">
               <div class="junior-spotlight-kicker">先补地基 · 初中数形微课（${juniorLessonsDone}/${juniorLessons.length}）</div>
               <div class="row-title">${renderRichText(nextJuniorLesson.title)}</div>
             </div>
             <span class="badge badge-junior">2 分钟</span>
           </button>
           <button type="button" class="junior-spotlight-all" id="btn-go-junior-lessons" aria-label="查看全部初中数形微课">
             全部 ${juniorLessons.length} 节 ${icon('chevronRight', 14)}
           </button>
         </section>`
      : ''}

    <!-- 2×2 趣味训练宫格 -->
    <section>
      <div class="section-head">
        <h3 class="section-title">趣味训练场</h3>
        <span class="section-hint">碎片时间 1 分钟开玩</span>
      </div>
      <div class="grid-2x2">
        <button type="button" class="mode-tile" id="tile-blitz">
          <div class="tile-top">
            <span class="tile-ic ic-amber">${icon('shieldAlert', 20)}</span>
            <span class="badge badge-muted num">${state.blitzBest?.score ? `最高 ${state.blitzBest.score}` : '60 秒'}</span>
          </div>
          <div>
            <div class="tile-name">防踩坑排雷</div>
            <div class="tile-desc">快判高频低级丢分陷阱</div>
          </div>
        </button>

        <button type="button" class="mode-tile" id="tile-puzzle">
          <div class="tile-top">
            <span class="tile-ic ic-blue">${icon('puzzle', 20)}</span>
            <span class="badge badge-primary num">${dueCount} 张待练</span>
          </div>
          <div>
            <div class="tile-name">公式拼积木</div>
            <div class="tile-desc">点选碎片拼出核心公式</div>
          </div>
        </button>

        <button type="button" class="mode-tile" id="tile-labs">
          <div class="tile-top">
            <span class="tile-ic ic-mint">${icon('chartLine', 20)}</span>
            <span class="badge badge-ok num">${labsDone}/7 通关</span>
          </div>
          <div>
            <div class="tile-name">交互函数图</div>
            <div class="tile-desc">拖滑杆调出相切与极值</div>
          </div>
        </button>

        <button type="button" class="mode-tile" id="tile-boss">
          <div class="tile-top">
            <span class="tile-ic ic-coral">${icon('heart', 20)}</span>
            <span class="badge ${wrongCount > 0 ? 'badge-err' : 'badge-ok'} num">${wrongCount > 0 ? `${wrongCount} 只待清` : '已清空'}</span>
          </div>
          <div>
            <div class="tile-name">错题消血条</div>
            <div class="tile-desc">连对 2 次直接 KO 移出</div>
          </div>
        </button>
      </div>
    </section>

    <!-- 提分工具箱（体检 · 15分钟冲刺 · 95分技能树） -->
    <section>
      <div class="section-head">
        <h3 class="section-title">保分提分工具箱</h3>
        <span class="section-hint">诊断 · 冲刺 · 路线图</span>
      </div>
      <div class="group-card">
        <button type="button" class="group-row" id="row-diagnostic">
          <span class="row-ic ic-mint">${icon('activity', 18)}</span>
          <div class="row-body">
            <div class="row-title">${state.diagnostic ? `基础体检报告（${state.diagnostic.totalRight}/${state.diagnostic.totalCount} 题）` : '3 分钟入学摸底体检'}</div>
            <div class="row-sub">${state.diagnostic ? `${state.diagnostic.weakFixes?.length || 0} 项专属补洞待完成` : '8 题测出 4 维薄弱点并生成路线'}</div>
          </div>
          <span class="badge ${state.diagnostic ? 'badge-ok' : 'badge-primary'}">${state.diagnostic ? '看报告' : '去体检'}</span>
        </button>
        <button type="button" class="group-row" id="row-sprint">
          <span class="row-ic ic-coral">${icon('timer', 18)}</span>
          <div class="row-body">
            <div class="row-title">15 分钟选填保分冲刺（41 分）</div>
            <div class="row-sub">6 单选 + 1 多选 + 1 填空 · 真题/无限变式</div>
          </div>
          <span class="badge badge-warn num">${state.sprintBest?.count ? `最高 ${state.sprintBest.score}/41` : '限时开考'}</span>
        </button>
        <button type="button" class="group-row" id="row-skill-tree">
          <span class="row-ic ic-blue">${icon('map', 18)}</span>
          <div class="row-body">
            <div class="row-title">95 分保分通关技能树</div>
            <div class="row-sub">初中 → 高一 → 高二 → 真题 4 阶地图</div>
          </div>
          <span class="badge badge-primary">技能树</span>
        </button>
        <button type="button" class="group-row" id="row-marbleslides">
          <span class="row-ic ic-mint">${icon('compass', 18)}</span>
          <div class="row-body">
            <div class="row-title">函数弹珠吃星（6 关物理滑道）</div>
            <div class="row-sub">拖参数改写函数曲线，让弹珠扫过 3 颗星</div>
          </div>
          <span class="badge ${marblesDone >= 6 ? 'badge-ok' : 'badge-primary'} num">${marblesDone}/6 通关</span>
        </button>
        <button type="button" class="group-row" id="row-smartscore">
          <span class="row-ic ic-amber">${icon('flame', 18)}</span>
          <div class="row-body">
            <div class="row-title">阶梯熟练度冲分（0→100）</div>
            <div class="row-sub">三档自适应出题 · 答错双栏对照 + 微课急救</div>
          </div>
          <span class="badge ${bestSmartScore >= 80 ? 'badge-ok' : 'badge-warn'} num">${bestSmartScore > 0 ? `最高 ${bestSmartScore}` : '冲 80 过关'}</span>
        </button>
        <button type="button" class="group-row" id="row-review">
          <span class="row-ic ic-blue">${icon('clock', 18)}</span>
          <div class="row-body">
            <div class="row-title">遗忘曲线每日回炉（1/3/7/14天）</div>
            <div class="row-sub">${revSum.dueCount > 0 ? `${revSum.dueCount} 项已到期，趁忘前 3 分钟巩固` : revSum.totalScheduled > 0 ? `共 ${revSum.totalScheduled} 项受保护 · ${revSum.nextDueDays || 1} 天后到期` : '微课/公式/错题自动按遗忘曲线排期'}</div>
          </div>
          <span class="badge ${revSum.dueCount > 0 ? 'badge-err' : 'badge-ok'} num">${revSum.dueCount > 0 ? `${revSum.dueCount} 项到期` : '去回炉'}</span>
        </button>
        <button type="button" class="group-row" id="row-ai-drawer">
          <span class="row-ic ic-mint">${icon('sparkles', 18)}</span>
          <div class="row-body">
            <div class="row-title">AI 数学助教 · 随时追问</div>
            <div class="row-sub">卡壳追问当前题，或直接输入学校作业题</div>
          </div>
          <span class="badge ${aiReady ? 'badge-ok' : 'badge-muted'}">${aiReady ? '已连接' : '1分钟配置'}</span>
        </button>
      </div>
    </section>

    <!-- 精简苹果风分组续学卡 -->
    <section>
      <div class="section-head">
        <h3 class="section-title">继续上次进度</h3>
        <button type="button" class="section-hint" style="color:var(--primary);font-weight:600;" id="btn-go-all-problems">全部题库 ›</button>
      </div>
      <div class="group-card">
        ${nextReal
          ? `<button type="button" class="group-row" id="row-next-real">
               <span class="row-ic ic-amber">${icon('trophy', 18)}</span>
               <div class="row-body">
                 <div class="row-title">${escapeHtml(String(nextReal.year))} 新高考Ⅰ卷 ${escapeHtml(nextReal.number)} · ${escapeHtml(nextReal.topic)}</div>
                 <div class="row-sub">2023–2025 保分真题 · 已拿稳 ${realDone}/${realList.length} 题</div>
               </div>
               <span class="badge badge-junior">真题实战</span>
             </button>`
          : ''}
        ${nextHsLesson
          ? `<button type="button" class="group-row" data-open-highschool-lesson="${escapeHtml(nextHsLesson.id)}">
               <span class="row-ic ic-blue">${icon('sparkles', 18)}</span>
               <div class="row-body">
                 <div class="row-title">${renderRichText(nextHsLesson.title)}</div>
                 <div class="row-sub">${escapeHtml(gradeShort)}微课 · 已通 ${gradeHsCleared}/${hsLessons.length} 节</div>
               </div>
               <span class="badge badge-primary">${escapeHtml(gradeShort)}微课</span>
             </button>`
          : ''}
        ${nextProblem
          ? `<button type="button" class="group-row" id="row-next-problem">
               <span class="row-ic ic-blue">${icon('checkCircle', 18)}</span>
               <div class="row-body">
                 <div class="row-title">${renderRichText(nextProblem.title)}</div>
                 <div class="row-sub">三步破题脚手架 · ${escapeHtml(nextProblem.levelLabel)}</div>
               </div>
               <span style="color:var(--primary);display:inline-flex;align-items:center;">${icon('chevronRight', 18)}</span>
             </button>`
          : ''}
        ${nextLab
          ? `<button type="button" class="group-row" id="row-next-lab">
               <span class="row-ic ic-mint">${icon('target', 18)}</span>
               <div class="row-body">
                 <div class="row-title">${escapeHtml(nextLab.title)}</div>
                 <div class="row-sub">动手调参小挑战 · ${escapeHtml(nextLab.book)}</div>
               </div>
               <span style="color:var(--primary);display:inline-flex;align-items:center;">${icon('chevronRight', 18)}</span>
             </button>`
          : ''}
        ${nextFormula
          ? `<button type="button" class="group-row" id="row-next-formula">
               <span class="row-ic ic-blue">${icon('book', 18)}</span>
               <div class="row-body">
                 <div class="row-title">${escapeHtml(nextFormula.title)}</div>
                 <div class="row-sub">核心公式卡 · 支持拼积木快测</div>
               </div>
               <span style="color:var(--primary);display:inline-flex;align-items:center;">${icon('chevronRight', 18)}</span>
             </button>`
          : ''}
      </div>
    </section>
  `;

  container.querySelectorAll('[data-pick-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      store.setActiveGrade(btn.dataset.pickGrade);
      renderTodayView(container, ctx);
    });
  });

  container.querySelector('#btn-start-first-diag')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openDiagnostic(false);
  });

  container.querySelector('#btn-start-daily')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openDailyChallenge(gradeMeta.id);
  });

  container.querySelector('#tile-blitz')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openTrapBlitz(gradeMeta.id);
  });

  container.querySelector('#tile-puzzle')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('formulas', { gradeId: gradeMeta.id, mode: 'puzzle' });
  });

  container.querySelector('#tile-labs')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('formulas', { gradeId: gradeMeta.id, mode: 'concept' });
  });

  container.querySelector('#tile-boss')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('profile');
  });

  container.querySelector('#btn-go-junior-lessons')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('formulas', { gradeId: 'junior', juniorTab: 'lessons' });
  });

  container.querySelector('#btn-go-all-problems')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('problems', { gradeId: gradeMeta.id, track: gradeMeta.topicFiles?.length ? 'drills' : 'real' });
  });

  container.querySelector('#row-diagnostic')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openDiagnostic(Boolean(state.diagnostic));
  });

  container.querySelector('#row-sprint')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openSprint();
  });

  container.querySelector('#row-skill-tree')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openSkillTree();
  });

  container.querySelector('#row-marbleslides')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openMarbleslides();
  });

  container.querySelector('#row-smartscore')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openSmartScore({ gradeId: gradeMeta.id });
  });

  container.querySelector('#row-review')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openReview();
  });

  container.querySelector('#row-ai-drawer')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openAiDrawer(null);
  });

  container.querySelector('#row-next-real')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('problems', { gradeId: gradeMeta.id, track: 'real', realId: nextReal.id });
  });

  container.querySelector('#row-next-problem')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('problems', { gradeId: gradeMeta.id, track: 'scaffold', problemId: nextProblem.id });
  });

  container.querySelector('#row-next-lab')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('formulas', { gradeId: gradeMeta.id, topicId: nextLab.topicId, mode: 'concept' });
  });

  container.querySelector('#row-next-formula')?.addEventListener('click', () => {
    sfx.tap();
    ctx.navigate('formulas', { gradeId: gradeMeta.id, formulaId: nextFormula.id, mode: 'study' });
  });
}
