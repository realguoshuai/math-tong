/**
 * 「我的」视图（v1.3.0）：多学习者切换 + 五册看板 + 错题 Boss 2格血条清理站 + 自学指南 + JSON备份 + AI预留
 */

import { AI_PRESETS, testAiConnection } from '../ai-coach.js';
import { getChapterMeta, getHighschoolLessons, getJuniorLessons, loadAllGrades, loadLearnGuide } from '../data-loader.js';
import { escapeHtml, renderRichText } from '../math-render.js';
import { icon } from '../components/icons.js';
import { sfx } from '../components/sfx.js';
import { CAUSE_MAP, ERROR_CAUSES, store } from '../store.js';

const viewState = {
  wrongFilter: 'all',
  guideOpen: false
};

const BOOKS_ORDER = ['必修一', '必修二', '选择性必修一', '选择性必修二', '选择性必修三'];

export async function renderProfileView(container, ctx, params = {}) {
  const state = store.getState();
  const [allData, learnGuide] = await Promise.all([loadAllGrades(), loadLearnGuide()]);
  const { allFormulas, allProblems, allTopics, allDrills, allGaokaoReal = [] } = allData;

  const { score, target, labsDone, juniorLessonsDone, highschoolLessonsDone } = store.computeBaseScore(allData);
  const totalInteractiveLabs = 7 + getJuniorLessons().length + getHighschoolLessons().length;
  const masteredFormulas = allFormulas.filter((f) => state.formulaProgress[f.id]?.status === 'mastered').length;
  const solvedProblems = allProblems.filter((p) => state.problemRecords[p.id] && !state.problemRecords[p.id].wrongActive).length;
  const solvedDrills = allDrills.filter((d) => state.drillRecords[d.id]?.right && !state.drillRecords[d.id]?.wrongActive).length;
  const solvedReal = allGaokaoReal.filter((r) => state.drillRecords[r.id]?.right && !state.drillRecords[r.id]?.wrongActive).length;

  const wrongScaffold = allProblems
    .map((p) => ({
      kind: 'scaffold',
      id: p.id,
      grade: p.grade,
      chapterId: p.chapterId,
      title: p.title,
      raw: p,
      cause: state.problemRecords[p.id]?.cause || state.problemRecords[p.id]?.result || 'no_idea',
      record: state.problemRecords[p.id]
    }))
    .filter((x) => x.record?.wrongActive);

  const wrongDrills = allDrills
    .map((d) => ({
      kind: 'drill',
      id: d.id,
      grade: d.grade,
      chapterId: d.chapterId,
      title: truncateRichPreview(d.q, 34),
      raw: d,
      cause: state.drillRecords[d.id]?.cause || 'no_idea',
      record: state.drillRecords[d.id]
    }))
    .filter((x) => x.record?.wrongActive);

  const wrongReal = allGaokaoReal
    .map((r) => ({
      kind: 'real',
      id: r.id,
      grade: r.grade,
      chapterId: r.chapterId,
      title: `${r.year} ${r.paper} ${r.number} · ${r.topic}`,
      raw: r,
      cause: state.drillRecords[r.id]?.cause || 'no_idea',
      record: state.drillRecords[r.id]
    }))
    .filter((x) => x.record?.wrongActive);

  const wrongCustom = (state.customWrongs || [])
    .filter((c) => c?.wrongActive)
    .map((c) => ({
      kind: 'custom',
      id: c.id,
      grade: 'g1',
      chapterId: c.chapterId,
      title: `${c.hasImage ? '[拍图] ' : ''}${c.title}`,
      raw: c,
      cause: c.cause || 'no_idea',
      record: c
    }));

  const wrongItems = [...wrongCustom, ...wrongScaffold, ...wrongDrills, ...wrongReal].sort((a, b) => (b.record.updatedAt || 0) - (a.record.updatedAt || 0));
  const filteredWrong = viewState.wrongFilter === 'all'
    ? wrongItems
    : wrongItems.filter((x) => x.cause === viewState.wrongFilter);

  const causeCounts = Object.fromEntries(ERROR_CAUSES.map((c) => [c.id, 0]));
  wrongItems.forEach((item) => {
    if (causeCounts[item.cause] !== undefined) causeCounts[item.cause] += 1;
  });

  const bookStats = [
    ...BOOKS_ORDER.map((bookName) => {
      const bookDrills = allDrills.filter((d) => d.book === bookName);
      const doneCount = bookDrills.filter((d) => state.drillRecords[d.id]?.right && !state.drillRecords[d.id]?.wrongActive).length;
      const pct = bookDrills.length ? Math.round((doneCount / bookDrills.length) * 100) : 0;
      return { bookName, doneCount, total: bookDrills.length, pct };
    }),
    {
      bookName: '新高考Ⅰ卷真题（2023–2025）',
      doneCount: solvedReal,
      total: allGaokaoReal.length,
      pct: allGaokaoReal.length ? Math.round((solvedReal / allGaokaoReal.length) * 100) : 0
    }
  ];

  const weakCounter = new Map();
  wrongItems.forEach((item) => weakCounter.set(item.chapterId, (weakCounter.get(item.chapterId) || 0) + 2));
  allFormulas.forEach((f) => {
    const prog = state.formulaProgress[f.id];
    if (prog && (prog.status === 'forgot' || prog.status === 'fuzzy')) {
      weakCounter.set(f.chapterId, (weakCounter.get(f.chapterId) || 0) + (prog.status === 'forgot' ? 2 : 1));
    }
  });
  const weakList = Array.from(weakCounter.entries())
    .map(([chapterId, sc]) => ({ meta: getChapterMeta(chapterId), score: sc }))
    .filter((x) => x.meta)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  container.innerHTML = `
    <!-- 多学习者档案 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title" style="display:flex;align-items:center;gap:6px;">${icon('user', 18)} 学习者档案</h2>
        <span class="section-hint">同设备进度隔离</span>
      </div>
      <div class="learner-chip-row mt-8">
        ${state.learners
          .map(
            (u) => `
          <button type="button" class="learner-chip ${u.id === state.activeLearner.id ? 'active' : ''}" data-pick-learner="${escapeHtml(u.id)}">
            ${escapeHtml(u.name)}
          </button>`
          )
          .join('')}
      </div>
      <div class="btn-row mt-12">
        <button type="button" class="btn btn-soft btn-sm" id="btn-add-learner">+ 新建学习者</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-rename-learner">重命名</button>
        ${state.learners.length > 1 ? '<button type="button" class="btn btn-outline btn-sm" id="btn-delete-learner" style="color:var(--err-text);">删除</button>' : ''}
      </div>
    </section>

    <!-- 错题 Boss 2 格血条清理站 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title" style="display:flex;align-items:center;gap:6px;color:var(--err-text);">${icon('heart', 18)} 错题 Boss 清理站</h2>
        <span class="badge ${wrongItems.length ? 'badge-err' : 'badge-ok'} num">${wrongItems.length} 只待消灭</span>
      </div>
      <p class="section-hint" style="margin-top:0;">每只错题有 2 格血条，重做对 1 次打成残血，连对 2 次直接 KO 移出！</p>

      <div class="btn-row mt-8" style="margin-bottom:10px;gap:6px;flex-wrap:nowrap;">
        <button type="button" class="btn btn-soft btn-sm" id="btn-prof-add-photo-wrong" style="min-width:0;padding:0 8px;white-space:nowrap;">${icon('camera', 14)} 拍错题</button>
        ${wrongItems.length > 0
          ? `<button type="button" class="btn btn-primary btn-sm" id="btn-prof-boss-rush" style="min-width:0;padding:0 8px;white-space:nowrap;">${icon('flame', 14)} Boss 连战</button>
             <button type="button" class="btn btn-outline btn-sm" id="btn-prof-print-wrongs" style="min-width:0;padding:0 8px;white-space:nowrap;">${icon('printer', 14)} A4 打印</button>`
          : ''}
      </div>

      ${wrongItems.length > 0
        ? `<div class="list-stack mt-8" style="margin-bottom:12px;">
             ${ERROR_CAUSES.filter((c) => causeCounts[c.id] > 0)
               .map((c) => {
                 const pct = Math.round((causeCounts[c.id] / wrongItems.length) * 100);
                 return `
                   <div>
                     <div style="display:flex;justify-content:space-between;font-size:12px;">
                       <span>${escapeHtml(c.label)}</span>
                       <span class="muted num">${causeCounts[c.id]} 题 (${pct}%)</span>
                     </div>
                     <div class="progress-track">
                       <div class="progress-fill" style="width:${pct}%;background:var(--err-text);"></div>
                     </div>
                   </div>`;
               })
               .join('')}
           </div>`
        : ''}

      <div class="segment-bar" style="margin-bottom:12px;">
        <button type="button" class="chapter-chip ${viewState.wrongFilter === 'all' ? 'active' : ''}" data-wrong-filter="all">全部 (${wrongItems.length})</button>
        ${ERROR_CAUSES.map(
          (c) => `<button type="button" class="chapter-chip ${viewState.wrongFilter === c.id ? 'active' : ''}" data-wrong-filter="${c.id}">${escapeHtml(c.label)} (${causeCounts[c.id]})</button>`
        ).join('')}
      </div>

      ${filteredWrong.length === 0
        ? '<div class="empty-state">太干净了！当前分类没有错题怪，去首页开一局 5 关挑战吧。</div>'
        : `<div class="group-card">
             ${filteredWrong
               .slice(0, 30)
               .map((item) => {
                 const ch = getChapterMeta(item.chapterId);
                 const cm = CAUSE_MAP[item.cause] || { label: '待重练', cls: 'badge-muted' };
                 const hp = item.record.consecutiveCorrect === 1 ? 1 : 2;
                 const isCooling = hp === 1 && item.record.nextReviewAt && Date.now() < item.record.nextReviewAt;
                 const badgeText = hp === 1 ? (isCooling ? '巩固冷却中' : '到期回炉 1/2') : '满血 2/2';
                 const badgeCls = hp === 1 ? (isCooling ? 'badge-muted' : 'badge-warn') : 'badge-err';
                 const subSuffix = isCooling ? ' · 建议明天回炉或用新数字变式秒清' : '';
                 return `
                   <button type="button" class="group-row" data-redo-kind="${item.kind}" data-redo-id="${escapeHtml(item.id)}" data-redo-grade="${escapeHtml(item.grade)}">
                     <span class="row-ic ${hp === 1 ? 'ic-amber' : 'ic-coral'}">${icon('heartFill', 17)}</span>
                     <div class="row-body">
                       <div class="row-title">${renderRichText(item.title)}</div>
                       <div class="row-sub">${escapeHtml(ch?.name || '')} · ${escapeHtml(cm.label)}${subSuffix}</div>
                       <div class="hp-bar">
                         <span class="hp-seg"></span>
                         <span class="hp-seg ${hp < 2 ? 'lost' : ''}"></span>
                       </div>
                     </div>
                     <span class="badge ${badgeCls}">${badgeText}</span>
                   </button>`;
               })
               .join('')}
           </div>`}
    </section>

    <!-- 15 分钟冲刺 · 真提分走势图 -->
    <section class="card">
      ${renderSprintTrendCard(state.sprintHistory || [])}
    </section>

    <!-- 学习数据看板 -->
    <section class="card">
      <div class="section-head" style="flex-wrap:wrap;row-gap:6px;">
        <h2 class="section-title" style="display:flex;align-items:center;gap:6px;">${icon('chartLine', 18)} 学习数据看板</h2>
        <span class="badge badge-primary num">保底 ${score}/${target} 分</span>
      </div>
      <div style="display:flex;align-items:center;justify-content:flex-end;gap:12px;margin-top:-2px;margin-bottom:6px;">
        <button type="button" class="inline-action-link" id="btn-prof-weekly-card">${icon('share', 13)} 生成战报图</button>
        <button type="button" class="inline-action-link" id="btn-prof-skill-tree">${icon('map', 13)} 95 分技能树 ›</button>
      </div>
      <div class="stats-grid mt-8">
        <div class="stat-box">
          <div class="stat-value" style="color:var(--primary);">${masteredFormulas}/${allFormulas.length}</div>
          <div class="stat-label">掌握公式</div>
        </div>
        <div class="stat-box">
          <div class="stat-value" style="color:var(--ok-text);">${labsDone + juniorLessonsDone + highschoolLessonsDone}/${totalInteractiveLabs}</div>
          <div class="stat-label">互动实验通关</div>
        </div>
        <div class="stat-box">
          <div class="stat-value" style="color:var(--primary);">${solvedProblems + solvedDrills + solvedReal}/${allProblems.length + allDrills.length + allGaokaoReal.length}</div>
          <div class="stat-label">已拿稳题</div>
        </div>
      </div>

      <div class="list-stack mt-12">
        ${bookStats
          .map(
            (b) => `
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px;">
              <span>${escapeHtml(b.bookName)}</span>
              <span class="muted num">${b.doneCount}/${b.total} 题 (${b.pct}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${b.pct}%;"></div>
            </div>
          </div>`
          )
          .join('')}
      </div>

      ${weakList.length > 0
        ? `<div class="mt-12" style="padding-top:12px;border-top:1px solid var(--border);">
             <div class="field-label">优先补强章节</div>
             <div class="learner-chip-row mt-8">
               ${weakList.map((w) => `<span class="badge badge-err">${escapeHtml(w.meta.name)} · 薄弱 ${w.score}</span>`).join('')}
             </div>
           </div>`
        : ''}
    </section>

    <!-- 数学应该怎么学 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title" style="display:flex;align-items:center;gap:6px;">${icon('compass', 18)} 数学应该怎么学</h2>
        <button type="button" class="btn btn-soft btn-sm" id="btn-toggle-guide">${viewState.guideOpen ? '收起 ▲' : '展开 8 节 ▼'}</button>
      </div>
      <p class="section-hint" style="margin-top:0;">四步闭环、五类错因用法、新高考 120 分钟时间分配与周学习节奏。</p>
      ${viewState.guideOpen ? `<div class="list-stack mt-12">${learnGuide.map(renderGuideSection).join('')}</div>` : ''}
    </section>

    <!-- 本地备份、进度口令换机与 AI 接口 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">本地进度备份与跨机口令</h2>
        <span class="badge badge-muted">纯本机隐私</span>
      </div>
      <p class="section-hint" style="margin-top:0;">iOS 建议点 Safari「分享 → 添加到主屏幕」防 7 天清缓存；换手机可直接复制口令发微信秒恢复（API Key 自动脱敏）。</p>
      <div class="btn-row mt-8">
        <button type="button" class="btn btn-primary btn-sm" id="btn-copy-sync-code">${icon('share', 14)} 复制进度口令</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-import-sync-code">${icon('upload', 14)} 粘贴口令恢复</button>
      </div>
      <div class="btn-row mt-8">
        <button type="button" class="btn btn-soft btn-sm" id="btn-export-json">${icon('download', 15)} 导出 JSON</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-import-trigger">${icon('upload', 15)} 导入 JSON</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-reset-progress" style="color:var(--err-text);">清空记录</button>
      </div>
      <input type="file" id="import-json-input" accept="application/json,.json" class="hidden">
    </section>

    <section class="card" id="ai-config-card">
      <div class="section-head">
        <h2 class="section-title" style="display:flex;align-items:center;gap:6px;">${icon('sparkles', 17)} AI 数学助教配置</h2>
        <span class="badge ${state.aiConfig.enabled && state.aiConfig.apiKey ? 'badge-ok' : 'badge-muted'}">${state.aiConfig.enabled && state.aiConfig.apiKey ? '已启用' : '未启用'}</span>
      </div>
      <p class="section-hint" style="margin-top:0;">点下方一键填入官方地址，贴入自己的 API Key 即可在全站随时追问（Key 仅存本机，导出备份自动脱敏）。</p>
      <div class="learner-chip-row mt-8" style="margin-bottom:10px;">
        ${AI_PRESETS.map((p) => `<button type="button" class="learner-chip" data-ai-preset="${p.id}">${escapeHtml(p.label)}</button>`).join('')}
      </div>
      <div class="list-stack">
        <label style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;">
          <input type="checkbox" id="ai-enabled" ${state.aiConfig.enabled ? 'checked' : ''} style="width:18px;height:18px;">
          开启全站 AI 苏格拉底追问抽屉
        </label>
        <div>
          <label class="field-label" for="ai-endpoint">接口地址（Base URL）</label>
          <input class="field-input" id="ai-endpoint" type="url" placeholder="https://api.deepseek.com/v1" value="${escapeHtml(state.aiConfig.endpoint)}">
        </div>
        <div>
          <label class="field-label" for="ai-model">模型名称</label>
          <input class="field-input" id="ai-model" type="text" placeholder="deepseek-chat" value="${escapeHtml(state.aiConfig.model)}">
        </div>
        <div>
          <label class="field-label" for="ai-apikey">API Key（仅存本机）</label>
          <input class="field-input" id="ai-apikey" type="password" placeholder="sk-..." value="${escapeHtml(state.aiConfig.apiKey)}">
        </div>
        <div id="ai-test-feedback" class="hidden"></div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary btn-sm" id="btn-save-ai">保存配置</button>
          <button type="button" class="btn btn-soft btn-sm" id="btn-test-ai">测试连通性</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-open-ai-now">打开 AI 抽屉</button>
        </div>
      </div>
    </section>
  `;

  container.querySelectorAll('[data-pick-learner]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      store.switchLearner(btn.dataset.pickLearner);
      ctx.toast(`已切换至「${store.getState().activeLearner.name}」`);
      renderProfileView(container, ctx);
    });
  });

  container.querySelector('#btn-add-learner')?.addEventListener('click', () => {
    const name = window.prompt('请输入新学习者名称（如：高一小明）', `同学${state.learners.length + 1}`);
    if (name !== null && name.trim()) {
      const u = store.createLearner(name);
      sfx.correct();
      ctx.toast(`已新建并切换到「${u.name}」`);
      renderProfileView(container, ctx);
    }
  });

  container.querySelector('#btn-rename-learner')?.addEventListener('click', () => {
    const name = window.prompt('修改当前学习者名称：', state.activeLearner.name);
    if (name !== null && name.trim()) {
      store.renameLearner(state.activeLearner.id, name);
      ctx.toast('已更新名称');
      renderProfileView(container, ctx);
    }
  });

  container.querySelector('#btn-delete-learner')?.addEventListener('click', () => {
    if (window.confirm(`确定删除学习者「${state.activeLearner.name}」及其全部记录吗？`)) {
      store.deleteLearner(state.activeLearner.id);
      ctx.toast('已删除该学习者档案');
      renderProfileView(container, ctx);
    }
  });

  container.querySelectorAll('[data-wrong-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      viewState.wrongFilter = btn.dataset.wrongFilter;
      renderProfileView(container, ctx);
    });
  });

  container.querySelectorAll('[data-redo-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      const { redoKind, redoId, redoGrade } = btn.dataset;
      if (redoKind === 'custom') ctx.openPhotoWrong({ viewId: redoId });
      else if (redoKind === 'real') ctx.navigate('problems', { gradeId: redoGrade, track: 'real', realId: redoId });
      else if (redoKind === 'drill') ctx.navigate('problems', { gradeId: redoGrade, track: 'drills', drillId: redoId });
      else ctx.navigate('problems', { gradeId: redoGrade, track: 'scaffold', problemId: redoId });
    });
  });

  container.querySelector('#btn-prof-add-photo-wrong')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openPhotoWrong();
  });

  container.querySelector('#btn-prof-boss-rush')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openBossRush();
  });

  container.querySelector('#btn-prof-print-wrongs')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openWrongPrint({
      wrongItems: filteredWrong.length ? filteredWrong : wrongItems,
      learnerName: state.activeLearner?.name || '同学A'
    });
  });

  container.querySelector('#btn-prof-weekly-card')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openWeeklyCard();
  });

  container.querySelector('#btn-prof-start-sprint')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openSprint();
  });

  container.querySelector('#btn-prof-skill-tree')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openSkillTree();
  });

  container.querySelector('#btn-toggle-guide')?.addEventListener('click', () => {
    sfx.tap();
    viewState.guideOpen = !viewState.guideOpen;
    renderProfileView(container, ctx);
  });

  container.querySelector('#btn-copy-sync-code')?.addEventListener('click', async () => {
    const code = store.exportSyncCode();
    try {
      await navigator.clipboard.writeText(code);
      sfx.correct();
      ctx.toast('进度口令已复制，可发微信跨机恢复');
    } catch {
      window.prompt('长按全选复制你的进度口令（MT1:...）：', code);
    }
  });

  container.querySelector('#btn-import-sync-code')?.addEventListener('click', () => {
    const code = window.prompt('粘贴以 MT1: 开头的进度口令以恢复全部学习进度：', '');
    if (!code || !code.trim()) return;
    try {
      store.importSyncCode(code);
      sfx.correct();
      ctx.toast('进度口令恢复成功！');
      renderProfileView(container, ctx);
    } catch (err) {
      sfx.wrong();
      ctx.toast(err.message || '口令格式无效，请检查是否粘贴完整');
    }
  });

  container.querySelector('#btn-export-json')?.addEventListener('click', () => {
    const content = store.exportJson();
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `math-tong-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    ctx.toast('全部学习者备份已导出');
  });

  const fileInput = container.querySelector('#import-json-input');
  container.querySelector('#btn-import-trigger')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      store.importJson(await file.text());
      sfx.correct();
      ctx.toast('学习记录已恢复');
      renderProfileView(container, ctx);
    } catch (err) {
      ctx.toast(err.message || '导入失败，请检查 JSON 文件');
    } finally {
      fileInput.value = '';
    }
  });

  container.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
    if (window.confirm(`确定清空「${state.activeLearner.name}」的全部学习记录吗？`)) {
      store.resetProgress();
      ctx.toast('已清空当前学习者记录');
      renderProfileView(container, ctx);
    }
  });

  container.querySelectorAll('[data-ai-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = AI_PRESETS.find((p) => p.id === btn.dataset.aiPreset);
      if (!preset) return;
      sfx.tap();
      const ep = container.querySelector('#ai-endpoint');
      const md = container.querySelector('#ai-model');
      const en = container.querySelector('#ai-enabled');
      if (ep) ep.value = preset.endpoint;
      if (md) md.value = preset.model;
      if (en) en.checked = true;
      ctx.toast(`已填入 ${preset.label} 预设，粘贴 API Key 后点保存即可`);
    });
  });

  container.querySelector('#btn-save-ai')?.addEventListener('click', () => {
    store.updateAiConfig({
      enabled: Boolean(container.querySelector('#ai-enabled')?.checked),
      endpoint: container.querySelector('#ai-endpoint')?.value?.trim() || '',
      model: container.querySelector('#ai-model')?.value?.trim() || 'deepseek-chat',
      apiKey: container.querySelector('#ai-apikey')?.value?.trim() || ''
    });
    sfx.correct();
    ctx.toast('AI 助教配置已保存');
    renderProfileView(container, ctx);
  });

  container.querySelector('#btn-test-ai')?.addEventListener('click', async () => {
    const fb = container.querySelector('#ai-test-feedback');
    const cfg = {
      enabled: true,
      endpoint: container.querySelector('#ai-endpoint')?.value?.trim() || '',
      model: container.querySelector('#ai-model')?.value?.trim() || 'deepseek-chat',
      apiKey: container.querySelector('#ai-apikey')?.value?.trim() || ''
    };
    if (fb) {
      fb.className = 'info-box';
      fb.textContent = '正在测试接口连通性…';
    }
    try {
      const res = await testAiConnection(cfg);
      sfx.correct();
      if (fb) {
        fb.className = 'feedback-banner ok';
        fb.textContent = `连通成功！模型回复：${res.reply}`;
      }
    } catch (err) {
      sfx.wrong();
      if (fb) {
        fb.className = 'feedback-banner err';
        fb.textContent = err.message || '连接失败';
      }
    }
  });

  container.querySelector('#btn-open-ai-now')?.addEventListener('click', () => {
    sfx.tap();
    ctx.openAiDrawer(null);
  });

  if (params.focusAi) {
    requestAnimationFrame(() => {
      container.querySelector('#ai-config-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
}

function renderSprintTrendCard(history) {
  if (!history.length) {
    return `
      <div class="section-head">
        <h2 class="section-title" style="display:flex;align-items:center;gap:6px;">${icon('timer', 18)} 15 分钟冲刺 · 真提分走势</h2>
        <span class="badge badge-muted">未建立基准</span>
      </div>
      <p class="section-hint" style="margin-top:0;">用 41 分限时小卷的真实客观成绩画一条提分曲线，告别“以为自己会了”。</p>
      <button type="button" class="btn btn-soft btn-block btn-sm mt-8" id="btn-prof-start-sprint">${icon('play', 14)} 做第 1 次 15 分钟摸底小卷（建立基准分）</button>
    `;
  }

  const ptsData = history.slice(-10);
  const firstScore = ptsData[0].score || 0;
  const lastScore = ptsData[ptsData.length - 1].score || 0;
  const delta = lastScore - firstScore;
  const deltaBadge = ptsData.length === 1
    ? `<span class="badge badge-primary num">首测基准 ${firstScore}/41</span>`
    : `<span class="badge ${delta > 0 ? 'badge-ok' : delta < 0 ? 'badge-err' : 'badge-muted'} num">较首测 ${delta > 0 ? `+${delta}` : delta} 分</span>`;

  const W = 320;
  const H = 128;
  const padL = 26;
  const padR = 16;
  const padT = 18;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const toY = (sc) => padT + plotH * (1 - Math.max(0, Math.min(41, sc)) / 41);
  const toX = (i) => (ptsData.length === 1 ? padL + plotW / 2 : padL + (plotW * i) / (ptsData.length - 1));

  const targetY = toY(32).toFixed(1);
  const coords = ptsData.map((d, i) => ({ x: toX(i), y: toY(d.score || 0), score: d.score || 0, sec: d.usedSec || 0 }));
  const polyPoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPoints = coords.length > 1
    ? `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${polyPoints} ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`
    : '';

  const svgHtml = `
    <svg class="sprint-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="15分钟保分冲刺历史成绩走势图">
      <line x1="${padL}" y1="${targetY}" x2="${W - padR}" y2="${targetY}" stroke="var(--ok-text)" stroke-width="1" stroke-dasharray="4 3" opacity="0.65"/>
      <text x="${padL + 2}" y="${(Number(targetY) - 4).toFixed(1)}" text-anchor="start" font-size="9.5" fill="var(--ok-text)" font-weight="600">保分线 32</text>
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border-strong)" stroke-width="1"/>
      <text x="${padL - 4}" y="${padT + 3}" text-anchor="end" font-size="9" fill="var(--text-muted)">41</text>
      <text x="${padL - 4}" y="${padT + plotH + 3}" text-anchor="end" font-size="9" fill="var(--text-muted)">0</text>
      ${areaPoints ? `<polygon points="${areaPoints}" fill="var(--primary)" opacity="0.1"/>` : ''}
      ${coords.length > 1 ? `<polyline points="${polyPoints}" fill="none" stroke="var(--primary)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${coords
        .map(
          (c, i) => `
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--surface)" stroke="var(--primary)" stroke-width="2.4"/>
        <text x="${c.x.toFixed(1)}" y="${Math.max(11, c.y - 7).toFixed(1)}" text-anchor="middle" font-size="10" fill="var(--text)" font-weight="700">${c.score}</text>
        <text x="${c.x.toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="9" fill="var(--text-muted)">第${history.length - ptsData.length + i + 1}场</text>`
        )
        .join('')}
    </svg>
  `;

  return `
    <div class="section-head">
      <h2 class="section-title" style="display:flex;align-items:center;gap:6px;">${icon('timer', 18)} 15 分钟冲刺 · 真提分走势</h2>
      ${deltaBadge}
    </div>
    ${svgHtml}
    <div class="sprint-chart-meta">
      <span class="section-hint num">${ptsData.length === 1 ? '再考 1 场即可连成提分折线' : `已累计实考 ${history.length} 场 · 最近 ${lastScore}/41 分`}</span>
      <button type="button" class="inline-action-link" id="btn-prof-start-sprint">再测一卷 ›</button>
    </div>
  `;
}

function truncateRichPreview(text, maxChars = 34) {
  const clean = String(text || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  const tokens = clean.match(/\$[^$]+\$|[^$]+/g) || [];
  let out = '';
  let visLen = 0;
  for (const tok of tokens) {
    if (tok.startsWith('$') && tok.endsWith('$')) {
      const innerLen = Math.max(2, tok.slice(1, -1).replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}]/g, '').length);
      if (visLen > 0 && visLen + innerLen > maxChars) {
        return `${out}…`;
      }
      out += tok;
      visLen += innerLen;
    } else {
      const remain = maxChars - visLen;
      if (tok.length > remain) {
        out += tok.slice(0, Math.max(0, remain));
        return `${out}…`;
      }
      out += tok;
      visLen += tok.length;
    }
  }
  return out;
}

function renderGuideSection(sec) {
  const blocksHtml = (sec.blocks || [])
    .map((b) => {
      if (b.type === 'text') return `<p>${renderRichText(b.content)}</p>`;
      if (b.type === 'list') return `<ul class="guide-list">${b.items.map((it) => `<li>${renderRichText(it)}</li>`).join('')}</ul>`;
      if (b.type === 'table') {
        return `<div class="guide-table-wrap"><table class="guide-table"><thead><tr>${b.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((cell) => `<td>${renderRichText(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
      return '';
    })
    .join('');
  return `<div class="guide-sec"><h4>${escapeHtml(sec.title)}</h4>${blocksHtml}</div>`;
}
