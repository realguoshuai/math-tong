/**
 * 「我的」视图（v2.0.0）：多学习者切换 + 五册数据看板 + 5类错因与连对2次消错题 + 自学方法指南 + 本地备份 + AI接口
 */

import { getChapterMeta, loadAllGrades, loadLearnGuide } from '../data-loader.js';
import { escapeHtml, renderRichText } from '../math-render.js';
import { CAUSE_MAP, ERROR_CAUSES, store } from '../store.js';

const viewState = {
  wrongFilter: 'all',
  guideOpen: false
};

const BOOKS_ORDER = ['必修一', '必修二', '选择性必修一', '选择性必修二', '选择性必修三'];

export async function renderProfileView(container, ctx) {
  const state = store.getState();
  const [{ allFormulas, allProblems, allTopics, allDrills }, learnGuide] = await Promise.all([
    loadAllGrades(),
    loadLearnGuide()
  ]);

  const masteredFormulas = allFormulas.filter((f) => state.formulaProgress[f.id]?.status === 'mastered').length;
  const learnedConcepts = allTopics.filter((t) => state.conceptLearned?.[t.id]).length;
  const solvedProblems = allProblems.filter((p) => state.problemRecords[p.id] && !state.problemRecords[p.id].wrongActive).length;
  const solvedDrills = allDrills.filter((d) => state.drillRecords[d.id]?.right && !state.drillRecords[d.id]?.wrongActive).length;

  // 合并三步破题错题 + 三星刷题错题
  const wrongScaffold = allProblems
    .map((p) => ({
      kind: 'scaffold',
      id: p.id,
      grade: p.grade,
      chapterId: p.chapterId,
      title: p.title,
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
      title: stripRichPreview(d.q),
      cause: state.drillRecords[d.id]?.cause || 'no_idea',
      record: state.drillRecords[d.id]
    }))
    .filter((x) => x.record?.wrongActive);

  const wrongItems = [...wrongScaffold, ...wrongDrills].sort((a, b) => (b.record.updatedAt || 0) - (a.record.updatedAt || 0));
  const filteredWrong = viewState.wrongFilter === 'all'
    ? wrongItems
    : wrongItems.filter((x) => x.cause === viewState.wrongFilter);

  // 五类错因分布
  const causeCounts = Object.fromEntries(ERROR_CAUSES.map((c) => [c.id, 0]));
  wrongItems.forEach((item) => {
    if (causeCounts[item.cause] !== undefined) causeCounts[item.cause] += 1;
  });

  // 五册进度统计
  const bookStats = BOOKS_ORDER.map((bookName) => {
    const bookDrills = allDrills.filter((d) => d.book === bookName);
    const doneCount = bookDrills.filter((d) => state.drillRecords[d.id]?.right && !state.drillRecords[d.id]?.wrongActive).length;
    const pct = bookDrills.length ? Math.round((doneCount / bookDrills.length) * 100) : 0;
    return { bookName, doneCount, total: bookDrills.length, pct };
  });

  // 薄弱章节预警
  const weakCounter = new Map();
  wrongItems.forEach((item) => {
    weakCounter.set(item.chapterId, (weakCounter.get(item.chapterId) || 0) + 2);
  });
  allFormulas.forEach((f) => {
    const prog = state.formulaProgress[f.id];
    if (prog && (prog.status === 'forgot' || prog.status === 'fuzzy')) {
      weakCounter.set(f.chapterId, (weakCounter.get(f.chapterId) || 0) + (prog.status === 'forgot' ? 2 : 1));
    }
  });
  const weakList = Array.from(weakCounter.entries())
    .map(([chapterId, score]) => ({ meta: getChapterMeta(chapterId), score }))
    .filter((x) => x.meta)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  container.innerHTML = `
    <!-- 多学习者档案 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">👤 多学习者档案</h2>
        <span class="section-hint">同设备进度隔离</span>
      </div>
      <div class="learner-chip-row mt-8">
        ${state.learners
          .map(
            (u) => `
          <button type="button" class="learner-chip ${u.id === state.activeLearner.id ? 'active' : ''}" data-pick-learner="${escapeHtml(u.id)}">
            ${u.id === state.activeLearner.id ? '● ' : ''}${escapeHtml(u.name)}
          </button>`
          )
          .join('')}
      </div>
      <div class="btn-row mt-12">
        <button type="button" class="btn btn-soft btn-sm" id="btn-add-learner">+ 新建学习者</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-rename-learner">重命名当前</button>
        ${state.learners.length > 1
          ? '<button type="button" class="btn btn-outline btn-sm" id="btn-delete-learner" style="color:var(--err-text);">删除当前</button>'
          : ''}
      </div>
    </section>

    <!-- 学习数据看板 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">📊 学习数据看板</h2>
        <span class="badge badge-primary">${escapeHtml(state.activeLearner.name)}</span>
      </div>
      <div class="stats-grid" style="margin-top:8px;">
        <div class="stat-box" style="background:var(--surface-muted);">
          <div class="stat-value" style="color:var(--primary);">${masteredFormulas}/${allFormulas.length}</div>
          <div class="stat-label muted">掌握公式</div>
        </div>
        <div class="stat-box" style="background:var(--surface-muted);">
          <div class="stat-value" style="color:var(--primary);">${learnedConcepts}/${allTopics.length}</div>
          <div class="stat-label muted">理解主题</div>
        </div>
        <div class="stat-box" style="background:var(--surface-muted);">
          <div class="stat-value" style="color:var(--primary);">${solvedProblems + solvedDrills}/${allProblems.length + allDrills.length}</div>
          <div class="stat-label muted">已拿下题数</div>
        </div>
      </div>

      <div class="list-stack mt-12">
        ${bookStats
          .map(
            (b) => `
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12.5px;">
              <span>${escapeHtml(b.bookName)}</span>
              <span class="muted">${b.doneCount}/${b.total} 题 (${b.pct}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${b.pct}%;"></div>
            </div>
          </div>`
          )
          .join('')}
      </div>
    </section>

    <!-- 错题本（5 类错因 + 连续做对 2 次消错题） -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">📕 错题本（连对 2 次自动消除）</h2>
        <span class="badge ${wrongItems.length ? 'badge-err' : 'badge-ok'}">${wrongItems.length} 题待攻克</span>
      </div>

      ${wrongItems.length > 0
        ? `<div class="list-stack mt-8" style="margin-bottom:10px;">
             ${ERROR_CAUSES.filter((c) => causeCounts[c.id] > 0)
               .map((c) => {
                 const pct = Math.round((causeCounts[c.id] / wrongItems.length) * 100);
                 return `
                   <div>
                     <div style="display:flex;justify-content:space-between;font-size:12px;">
                       <span>${escapeHtml(c.label)}</span>
                       <span class="muted">${causeCounts[c.id]} 题 (${pct}%)</span>
                     </div>
                     <div class="progress-track">
                       <div class="progress-fill" style="width:${pct}%;background:var(--err-text);"></div>
                     </div>
                   </div>`;
               })
               .join('')}
           </div>`
        : ''}

      <div class="segment-bar" style="margin-bottom:10px;">
        <button type="button" class="chapter-chip ${viewState.wrongFilter === 'all' ? 'active' : ''}" data-wrong-filter="all">
          全部 (${wrongItems.length})
        </button>
        ${ERROR_CAUSES.map(
          (c) => `
          <button type="button" class="chapter-chip ${viewState.wrongFilter === c.id ? 'active' : ''}" data-wrong-filter="${c.id}">
            ${escapeHtml(c.label)} (${causeCounts[c.id]})
          </button>`
        ).join('')}
      </div>

      ${filteredWrong.length === 0
        ? '<div class="empty-state">当前分类下还没有错题，去「刷思路」或「三星刷题」练几道吧！</div>'
        : `<div class="list-stack">
             ${filteredWrong
               .slice(0, 30)
               .map((item) => {
                 const ch = getChapterMeta(item.chapterId);
                 const cm = CAUSE_MAP[item.cause] || { label: '待重练', cls: 'badge-muted' };
                 const progressTag = item.record.consecutiveCorrect === 1
                   ? '<span class="badge badge-warn">再对1次消除</span>'
                   : `<span class="badge ${cm.cls}">${escapeHtml(cm.label)}</span>`;
                 return `
                   <button type="button" class="task-row" data-redo-kind="${item.kind}" data-redo-id="${escapeHtml(item.id)}" data-redo-grade="${escapeHtml(item.grade)}">
                     <div style="min-width:0;flex:1;">
                       <div class="task-row-title">${escapeHtml(item.title)}</div>
                       <div class="task-row-sub">${item.kind === 'scaffold' ? '三步破题' : '三星刷题'} · ${escapeHtml(ch?.name || '')}</div>
                     </div>
                     ${progressTag}
                   </button>`;
               })
               .join('')}
           </div>`}
    </section>

    <!-- 薄弱章节预警 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">薄弱章节预警</h2>
        <span class="section-hint">根据遗忘与错题自动统计</span>
      </div>
      ${weakList.length === 0
        ? '<div class="empty-state" style="padding:14px;">多做几张公式卡和练习题后，这里会自动标出最需要补的章节。</div>'
        : `<div class="list-stack">
             ${weakList
               .map(
                 (item) => `
               <div>
                 <div style="display:flex;justify-content:space-between;font-size:13px;">
                   <span>${escapeHtml(item.meta.gradeLabel)} · ${escapeHtml(item.meta.name)}</span>
                   <span class="muted">薄弱指数 ${item.score}</span>
                 </div>
                 <div class="progress-track">
                   <div class="progress-fill" style="width:${Math.min(100, item.score * 15)}%;background:var(--err-text);"></div>
                 </div>
               </div>`
               )
               .join('')}
           </div>`}
    </section>

    <!-- 数学应该怎么学（自学方法指南） -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">🧭 数学应该怎么学（自学指南）</h2>
        <button type="button" class="btn btn-soft btn-sm" id="btn-toggle-guide">
          ${viewState.guideOpen ? '收起 ▲' : '展开 8 节指南 ▼'}
        </button>
      </div>
      <p class="section-hint" style="margin-top:0;">从零补起的四步闭环、五类错因用法、新高考 120 分钟时间分配与周学习节奏。</p>
      ${viewState.guideOpen
        ? `<div class="list-stack mt-12">
             ${learnGuide.map((sec) => renderGuideSection(sec)).join('')}
           </div>`
        : ''}
    </section>

    <!-- 本地备份 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">本地数据备份与恢复</h2>
        <span class="section-hint">防 iOS 清理缓存</span>
      </div>
      <p class="section-hint" style="margin-top:0;">所有学习者进度保存在当前设备浏览器中。建议把「数学通」添加到主屏幕，并定期导出 JSON 备份。</p>
      <div class="btn-row">
        <button type="button" class="btn btn-soft btn-sm" id="btn-export-json">导出全部进度备份</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-import-trigger">导入恢复备份</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-reset-progress" style="color:var(--err-text);">清空当前记录</button>
      </div>
      <input type="file" id="import-json-input" accept="application/json,.json" class="hidden">
    </section>

    <!-- AI 助教预留 -->
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">AI 助教预留接口（二期扩展）</h2>
        <span class="badge ${state.aiConfig.enabled ? 'badge-ok' : 'badge-muted'}">${state.aiConfig.enabled ? '已开启' : '未启用'}</span>
      </div>
      <p class="section-hint" style="margin-top:0;">一期纯静态无需填写；后期可直接填入任意 OpenAI 兼容接口（或自建中转代理）启用题目追问，密钥仅保存在本机浏览器。</p>
      <div class="list-stack">
        <label style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;">
          <input type="checkbox" id="ai-enabled" ${state.aiConfig.enabled ? 'checked' : ''} style="width:18px;height:18px;">
          启用「刷思路」页的 AI 启发式追问
        </label>
        <div>
          <label class="field-label" for="ai-endpoint">接口地址（Base URL）</label>
          <input class="field-input" id="ai-endpoint" type="url" placeholder="例如 https://api.deepseek.com/v1" value="${escapeHtml(state.aiConfig.endpoint)}">
        </div>
        <div>
          <label class="field-label" for="ai-model">模型名称</label>
          <input class="field-input" id="ai-model" type="text" placeholder="例如 deepseek-chat" value="${escapeHtml(state.aiConfig.model)}">
        </div>
        <div>
          <label class="field-label" for="ai-apikey">API Key（仅存本机，导出备份时自动脱敏）</label>
          <input class="field-input" id="ai-apikey" type="password" placeholder="sk-..." value="${escapeHtml(state.aiConfig.apiKey)}">
        </div>
        <button type="button" class="btn btn-primary btn-block" id="btn-save-ai">保存 AI 接口配置</button>
      </div>
    </section>
  `;

  // 多学习者事件
  container.querySelectorAll('[data-pick-learner]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.switchLearner(btn.dataset.pickLearner);
      ctx.toast(`已切换至「${store.getState().activeLearner.name}」`);
      renderProfileView(container, ctx);
    });
  });

  container.querySelector('#btn-add-learner')?.addEventListener('click', () => {
    const name = window.prompt('请输入新学习者名称（如：高一小明）', `同学${state.learners.length + 1}`);
    if (name !== null && name.trim()) {
      const u = store.createLearner(name);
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

  // 错题本事件
  container.querySelectorAll('[data-wrong-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.wrongFilter = btn.dataset.wrongFilter;
      renderProfileView(container, ctx);
    });
  });

  container.querySelectorAll('[data-redo-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const { redoKind, redoId, redoGrade } = btn.dataset;
      if (redoKind === 'drill') {
        ctx.navigate('problems', { gradeId: redoGrade, track: 'drills', drillId: redoId });
      } else {
        ctx.navigate('problems', { gradeId: redoGrade, track: 'scaffold', problemId: redoId });
      }
    });
  });

  // 指南开关
  container.querySelector('#btn-toggle-guide')?.addEventListener('click', () => {
    viewState.guideOpen = !viewState.guideOpen;
    renderProfileView(container, ctx);
  });

  // 导出导入重置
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
  container.querySelector('#btn-import-trigger')?.addEventListener('click', () => {
    fileInput?.click();
  });

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      store.importJson(text);
      ctx.toast('学习记录已恢复');
      renderProfileView(container, ctx);
    } catch (err) {
      ctx.toast(err.message || '导入失败，请检查 JSON 文件');
    } finally {
      fileInput.value = '';
    }
  });

  container.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
    if (window.confirm(`确定清空「${state.activeLearner.name}」的全部学习记录和错题本吗？`)) {
      store.resetProgress();
      ctx.toast('已清空当前学习者记录');
      renderProfileView(container, ctx);
    }
  });

  container.querySelector('#btn-save-ai')?.addEventListener('click', () => {
    store.updateAiConfig({
      enabled: Boolean(container.querySelector('#ai-enabled')?.checked),
      endpoint: container.querySelector('#ai-endpoint')?.value?.trim() || '',
      model: container.querySelector('#ai-model')?.value?.trim() || 'deepseek-chat',
      apiKey: container.querySelector('#ai-apikey')?.value?.trim() || ''
    });
    ctx.toast('AI 接口配置已保存');
    renderProfileView(container, ctx);
  });
}

function stripRichPreview(text) {
  const clean = String(text || '')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > 34 ? `${clean.slice(0, 34)}…` : clean;
}

function renderGuideSection(sec) {
  const blocksHtml = (sec.blocks || [])
    .map((b) => {
      if (b.type === 'text') return `<p>${renderRichText(b.content)}</p>`;
      if (b.type === 'list') {
        return `<ul class="guide-list">${b.items.map((it) => `<li>${renderRichText(it)}</li>`).join('')}</ul>`;
      }
      if (b.type === 'table') {
        return `
          <div class="guide-table-wrap">
            <table class="guide-table">
              <thead><tr>${b.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
              <tbody>
                ${b.rows.map((r) => `<tr>${r.map((cell) => `<td>${renderRichText(cell)}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>`;
      }
      return '';
    })
    .join('');

  return `
    <div class="guide-sec">
      <h4>${escapeHtml(sec.title)}</h4>
      ${blocksHtml}
    </div>
  `;
}
