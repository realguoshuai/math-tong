/**
 * 「我的」视图：错题本 + 薄弱诊断 + 本地备份 + AI 助教预留配置
 */

import { getChapterMeta, loadAllGrades } from '../data-loader.js';
import { escapeHtml } from '../math-render.js';
import { store } from '../store.js';

const viewState = {
  wrongFilter: 'all' // 'all' | 'no_idea' | 'forgot_formula' | 'calc_error'
};

const REASON_MAP = {
  no_idea: { label: '没思路', cls: 'badge-err' },
  forgot_formula: { label: '公式忘了', cls: 'badge-warn' },
  calc_error: { label: '计算粗心', cls: 'badge-warn' }
};

export async function renderProfileView(container, ctx) {
  const state = store.getState();
  const { allFormulas, allProblems } = await loadAllGrades();

  const masteredFormulas = allFormulas.filter((f) => state.formulaProgress[f.id]?.status === 'mastered').length;
  const solvedProblems = allProblems.filter((p) => state.problemRecords[p.id]?.result === 'solved').length;

  const wrongItems = allProblems
    .map((p) => ({ problem: p, record: state.problemRecords[p.id] }))
    .filter((x) => x.record && x.record.result !== 'solved')
    .sort((a, b) => b.record.updatedAt - a.record.updatedAt);

  const filteredWrong = viewState.wrongFilter === 'all'
    ? wrongItems
    : wrongItems.filter((x) => x.record.result === viewState.wrongFilter);

  // 薄弱章节统计（按错题数 + 忘了公式数排序）
  const weakCounter = new Map();
  wrongItems.forEach(({ problem }) => {
    weakCounter.set(problem.chapterId, (weakCounter.get(problem.chapterId) || 0) + 2);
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
    <section class="card">
      <div class="section-head">
        <h2 class="section-title">学习总览</h2>
        <span class="badge badge-primary">纯本地零隐私泄露</span>
      </div>
      <div class="stats-grid" style="margin-top:8px;">
        <div class="stat-box" style="background:var(--surface-muted);">
          <div class="stat-value" style="color:var(--primary);">${masteredFormulas}/${allFormulas.length}</div>
          <div class="stat-label muted">已掌握公式</div>
        </div>
        <div class="stat-box" style="background:var(--surface-muted);">
          <div class="stat-value" style="color:var(--primary);">${solvedProblems}/${allProblems.length}</div>
          <div class="stat-label muted">已拿下破题</div>
        </div>
        <div class="stat-box" style="background:var(--surface-muted);">
          <div class="stat-value" style="color:var(--err-text);">${wrongItems.length}</div>
          <div class="stat-label muted">待攻克错题</div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="section-head">
        <h2 class="section-title">错题本（按卡壳原因攻克）</h2>
        <span class="section-hint">点击立刻重练</span>
      </div>
      <div class="segment-bar" style="margin-bottom:10px;">
        ${[
          ['all', `全部 (${wrongItems.length})`],
          ['no_idea', '没思路'],
          ['forgot_formula', '公式忘了'],
          ['calc_error', '计算粗心']
        ]
          .map(
            ([k, label]) => `
          <button type="button" class="chapter-chip ${viewState.wrongFilter === k ? 'active' : ''}" data-wrong-filter="${k}">
            ${escapeHtml(label)}
          </button>`
          )
          .join('')}
      </div>
      ${filteredWrong.length === 0
        ? '<div class="empty-state">当前分类下还没有错题，去「刷思路」练两道吧！</div>'
        : `<div class="list-stack">
             ${filteredWrong
               .map(({ problem, record }) => {
                 const ch = getChapterMeta(problem.chapterId);
                 const rm = REASON_MAP[record.result] || { label: '待重练', cls: 'badge-muted' };
                 return `
                   <button type="button" class="task-row" data-redo-problem="${escapeHtml(problem.id)}" data-redo-grade="${escapeHtml(problem.grade)}">
                     <div>
                       <div class="task-row-title">${escapeHtml(problem.title)}</div>
                       <div class="task-row-sub">${escapeHtml(ch?.gradeLabel || '')} · ${escapeHtml(ch?.name || '')}</div>
                     </div>
                     <span class="badge ${rm.cls}">${rm.label}</span>
                   </button>
                 `;
               })
               .join('')}
           </div>`}
    </section>

    <section class="card">
      <div class="section-head">
        <h2 class="section-title">薄弱章节预警</h2>
        <span class="section-hint">根据遗忘与卡壳自动统计</span>
      </div>
      ${weakList.length === 0
        ? '<div class="empty-state" style="padding:14px;">多做几张公式卡和思路题后，这里会自动标出你最需要补的章节。</div>'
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
                   <div class="progress-fill" style="width:${Math.min(100, item.score * 20)}%;background:var(--err-text);"></div>
                 </div>
               </div>`
               )
               .join('')}
           </div>`}
    </section>

    <section class="card">
      <div class="section-head">
        <h2 class="section-title">本地数据备份与恢复</h2>
        <span class="section-hint">防 iOS 清理缓存</span>
      </div>
      <p class="section-hint" style="margin-top:0;">所有学习进度保存在当前设备浏览器中。建议把「数学通」添加到主屏幕，并定期导出 JSON 备份。</p>
      <div class="btn-row">
        <button type="button" class="btn btn-soft btn-sm" id="btn-export-json">导出进度备份</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-import-trigger">导入恢复备份</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-reset-progress" style="color:var(--err-text);">清空记录</button>
      </div>
      <input type="file" id="import-json-input" accept="application/json,.json" class="hidden">
    </section>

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

  container.querySelectorAll('[data-wrong-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.wrongFilter = btn.dataset.wrongFilter;
      renderProfileView(container, ctx);
    });
  });

  container.querySelectorAll('[data-redo-problem]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.navigate('problems', {
        gradeId: btn.dataset.redoGrade,
        problemId: btn.dataset.redoProblem
      });
    });
  });

  container.querySelector('#btn-export-json')?.addEventListener('click', () => {
    const content = store.exportJson();
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `math-tong-backup-${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    ctx.toast('备份文件已导出');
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
    if (window.confirm('确定要清空所有公式掌握记录和错题本吗？（建议先导出备份）')) {
      store.resetProgress();
      ctx.toast('已清空学习记录');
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
