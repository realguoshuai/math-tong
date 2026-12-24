/**
 * 限时实战冲刺与保底小套卷引擎（v1.14.0）
 * 模式 1/2：15 分钟选填保分冲刺（41 分：6 单选 + 1 多选 + 1 填空自动判分）
 * 模式 3：周末 45 分钟 90 分保底小套卷（8 单选 40 + 2 多选 12 + 2 填空自动判分 10 + 2 解答踩点自评 28 = 90 分）
 */

import { getGaokaoReal, initCoreData } from '../data-loader.js';
import { bindMathKeypad, checkMathAnswer, renderMathKeypadHtml } from '../math-eval.js';
import { escapeHtml, hydratePendingMath, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { openScratchpad } from './scratchpad.js';
import { burstConfetti, sfx } from './sfx.js';
import { generateVariantSprintSingles } from './variant-gen.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function buildSprintPaper(mode, realList) {
  const singlesPool = realList.filter((q) => q.type === 1);
  const multisPool = realList.filter((q) => q.type === 2);
  const fillsPool = realList.filter((q) => q.type === 3);
  const essaysPool = realList.filter((q) => q.type === 4);

  if (mode === 'weekend') {
    const singles = shuffle(singlesPool).slice(0, 8).map((q) => ({ ...q, score: 5 }));
    const multis = shuffle(multisPool).slice(0, 2).map((q) => ({ ...q, score: 6 }));
    const fills = shuffle(fillsPool).slice(0, 2).map((q) => ({ ...q, score: 5 }));
    const essays = shuffle(essaysPool).slice(0, 2).map((q, idx) => ({ ...q, score: idx === 0 ? 13 : 15 }));
    return [...singles, ...multis, ...fills, ...essays].filter(Boolean);
  }

  const singles = mode === 'variant'
    ? generateVariantSprintSingles(6)
    : shuffle(singlesPool).slice(0, 6).map((q) => ({ ...q, score: 5 }));
  const multi = { ...shuffle(multisPool)[0], score: 6 };
  const fill = { ...shuffle(fillsPool)[0], score: 5 };
  return [...singles, multi, fill].filter(Boolean);
}

export async function openSprintModal({ ctx, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  await initCoreData();
  const realList = getGaokaoReal();

  let phase = 'setup'; // 'setup' | 'running' | 'report'
  let mode = 'real'; // 'real' | 'variant' | 'weekend'
  let totalSecLimit = 15 * 60;
  let paper = [];
  let idx = 0;
  let remaining = 15 * 60;
  let timerId = null;
  let questionStartAt = 0;
  let answers = [];
  let spentMs = [];
  let fillJudges = {}; // idx -> true | false | null
  let essayJudges = {}; // idx -> number (earned points)
  let batchAddedWrong = false;
  let currentRunId = null;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const stopTimer = () => {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  const commitQuestionTime = () => {
    if (phase === 'running' && questionStartAt > 0 && spentMs[idx] !== undefined) {
      spentMs[idx] += Date.now() - questionStartAt;
      questionStartAt = Date.now();
    }
  };

  const close = () => {
    stopTimer();
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  const startRun = (pickedMode) => {
    mode = pickedMode;
    totalSecLimit = mode === 'weekend' ? 45 * 60 : 15 * 60;
    paper = buildSprintPaper(mode, realList);
    idx = 0;
    remaining = totalSecLimit;
    answers = paper.map((q) => (q.type === 2 ? new Set() : null));
    spentMs = paper.map(() => 0);
    fillJudges = {};
    essayJudges = {};
    batchAddedWrong = false;
    currentRunId = `sp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    phase = 'running';
    questionStartAt = Date.now();

    stopTimer();
    timerId = setInterval(() => {
      remaining -= 1;
      const clockEl = root.querySelector('#sprint-clock');
      if (clockEl) {
        clockEl.textContent = formatClock(remaining);
        clockEl.classList.toggle('urgent', remaining <= 180);
      }
      if (remaining <= 0) {
        finishExam();
      }
    }, 1000);
    render();
  };

  const gradePaper = () => {
    let totalScore = 0;
    let maxScore = 0;
    const details = paper.map((q, i) => {
      const sc = q.score || 5;
      maxScore += sc;
      let earned = 0;
      let status = 'wrong';
      if (q.type === 1) {
        if (answers[i] === q.ans) { earned = sc; status = 'right'; }
      } else if (q.type === 2) {
        const picked = answers[i] instanceof Set ? Array.from(answers[i]).sort((a, b) => a - b) : [];
        const target = [...(q.ans || [])].sort((a, b) => a - b);
        if (picked.length > 0 && picked.length === target.length && picked.every((v, k) => v === target[k])) {
          earned = sc;
          status = 'right';
        } else if (picked.length > 0 && picked.every((v) => target.includes(v))) {
          earned = Math.round(sc / 2);
          status = 'partial';
        }
      } else if (q.type === 3) {
        if (fillJudges[i] === true) { earned = sc; status = 'right'; }
        else if (fillJudges[i] === null) { status = 'pending'; }
      } else if (q.type === 4) {
        if (typeof essayJudges[i] === 'number') {
          earned = essayJudges[i];
          status = earned >= sc ? 'right' : earned > 0 ? 'partial' : 'wrong';
        } else {
          status = 'pending';
        }
      }
      totalScore += earned;
      return { q, i, earned, max: sc, status, sec: Math.round((spentMs[i] || 0) / 1000) };
    });
    return { totalScore, maxScore, details };
  };

  const finishExam = () => {
    commitQuestionTime();
    stopTimer();
    paper.forEach((q, i) => {
      if (q.type === 3) {
        const checked = checkMathAnswer(answers[i] || '', q.ansDisplay || '');
        if (checked.status === 'right') fillJudges[i] = true;
        else if (checked.status === 'wrong') fillJudges[i] = false;
        else fillJudges[i] = null;
      }
    });
    phase = 'report';
    const { totalScore, maxScore } = gradePaper();
    if (mode !== 'weekend') {
      store.recordSprint(totalScore, totalSecLimit - remaining, { id: currentRunId, mode });
    }
    sfx.victory();
    if (totalScore / Math.max(1, maxScore) >= 0.72) burstConfetti();
    render();
  };

  const confirmSubmit = () => {
    const unanswered = paper.filter((q, i) => {
      if (q.type === 4) return false;
      const a = answers[i];
      if (a instanceof Set) return a.size === 0;
      if (typeof a === 'string') return a.trim().length === 0;
      return a === null || a === undefined;
    }).length;
    if (unanswered > 0 && !window.confirm(`还有 ${unanswered} 道选填题尚未作答，确定现在交卷吗？`)) {
      return;
    }
    finishExam();
  };

  const render = () => {
    if (phase === 'setup') {
      const best = store.getState().sprintBest || { score: 0, count: 0 };
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="sprint-close" aria-label="关闭">${icon('x', 18)}</button>
            <div style="flex:1;min-width:0;">
              <span class="badge badge-primary">${icon('timer', 13)} 新高考限时保分实战</span>
            </div>
          </div>
          <div class="challenge-body">
            <div class="card">
              <div class="section-head">
                <h2 class="section-title">选择限时实战套卷</h2>
                <span class="badge badge-ok num">${best.count ? `15分最高 ${best.score}/41` : '首战'}</span>
              </div>
              <p class="section-hint" style="margin-top:0;">单选、多选与填空全部自动判分并监测超时题，大题支持交卷后按高考踩点自评。</p>
              <div class="group-card mt-12">
                <button type="button" class="group-row" id="sprint-start-real">
                  <span class="row-ic ic-amber">${icon('trophy', 18)}</span>
                  <div class="row-body">
                    <div class="row-title">15 分钟选填真题卷（41 分）</div>
                    <div class="row-sub">6 单选 + 1 多选 + 1 填空 · 计入真提分折线图</div>
                  </div>
                  <span class="badge badge-primary">15分钟 ›</span>
                </button>
                <button type="button" class="group-row" id="sprint-start-variant">
                  <span class="row-ic ic-blue">${icon('refresh', 18)}</span>
                  <div class="row-body">
                    <div class="row-title">15 分钟无限新数字卷（41 分）</div>
                    <div class="row-sub">6 道实时新数字母题 + 2 道真题多选/填空</div>
                  </div>
                  <span class="badge badge-ok">15分钟 ›</span>
                </button>
                <button type="button" class="group-row" id="sprint-start-weekend">
                  <span class="row-ic ic-coral">${icon('timer', 18)}</span>
                  <div class="row-body">
                    <div class="row-title">周末 45 分钟 90 分保底小套卷</div>
                    <div class="row-sub">8 单选 + 2 多选 + 2 填空 + 2 解答（第15/16题）</div>
                  </div>
                  <span class="badge badge-warn">90分卷 ›</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;

      root.querySelector('#sprint-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#sprint-start-real')?.addEventListener('click', () => { sfx.tap(); startRun('real'); });
      root.querySelector('#sprint-start-variant')?.addEventListener('click', () => { sfx.tap(); startRun('variant'); });
      root.querySelector('#sprint-start-weekend')?.addEventListener('click', () => { sfx.tap(); startRun('weekend'); });
      return;
    }

    if (phase === 'report') {
      const { totalScore, maxScore, details } = gradePaper();
      const usedSec = totalSecLimit - remaining;
      const slowItems = details.filter((d) => d.sec >= (d.q.type === 4 ? 480 : 120));
      const realWrongs = details.filter((d) => d.status !== 'right' && d.status !== 'pending' && d.q.id && d.q.id.startsWith('gk'));
      const pendingFills = details.filter((d) => d.q.type === 3 && fillJudges[d.i] === null);
      const pendingEssays = details.filter((d) => d.q.type === 4 && typeof essayJudges[d.i] !== 'number');

      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="sprint-close" aria-label="关闭">${icon('x', 18)}</button>
            <div style="flex:1;min-width:0;">
              <span class="badge badge-primary">${mode === 'weekend' ? '90 分小套卷成绩单' : '15 分钟冲刺成绩单'}</span>
            </div>
            <span class="section-hint num">用时 ${formatClock(usedSec)}</span>
          </div>
          <div class="challenge-body">
            <div class="card">
              <div class="section-head">
                <h2 class="section-title">本场保分得分</h2>
                <span class="badge ${totalScore / Math.max(1, maxScore) >= 0.72 ? 'badge-ok' : 'badge-warn'} num" style="font-size:14px;">${totalScore} / ${maxScore} 分</span>
              </div>
              <div class="stats-grid mt-8">
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--ok-text);">${details.filter((d) => d.status === 'right').length}/${paper.length}</div>
                  <div class="stat-label">全对题数</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--primary);">${formatClock(usedSec)}</div>
                  <div class="stat-label">总耗时</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:${slowItems.length ? 'var(--err-text)' : 'var(--ok-text)'};">${slowItems.length} 题</div>
                  <div class="stat-label">偏慢卡壳题</div>
                </div>
              </div>

              ${pendingFills.map((d) => `
                <div class="info-box mt-12">
                  <div class="info-box-title">第 ${d.i + 1} 题（填空）无法自动判别此格式，请自核</div>
                  <div class="mt-8">你的填写：<strong>${escapeHtml(answers[d.i] || '未填')}</strong> · 官方答案：${renderRichText(d.q.ansDisplay || '')}</div>
                  <div class="judge-grid mt-8">
                    <button type="button" class="btn btn-ok-cta" data-sp-fill-ok="${d.i}">${icon('check', 15)} 算对了 +${d.max}</button>
                    <button type="button" class="btn btn-danger-cta" data-sp-fill-no="${d.i}">${icon('x', 15)} 算错了 0</button>
                  </div>
                </div>`).join('')}

              ${pendingEssays.map((d) => `
                <div class="info-box mt-12">
                  <div class="info-box-title">第 ${d.i + 1} 题（解答题 · 满分 ${d.max} 分）请对照解析给步骤分</div>
                  <div class="mt-8" style="font-size:13px;"><strong>官方答案：</strong>${renderRichText(d.q.ans || '')}</div>
                  <div class="btn-row mt-8">
                    <button type="button" class="btn btn-ok-cta btn-sm" data-sp-essay-i="${d.i}" data-sp-essay-pts="${d.max}">全会 ${d.max} 分</button>
                    <button type="button" class="btn btn-soft btn-sm" data-sp-essay-i="${d.i}" data-sp-essay-pts="${Math.round(d.max * 0.6)}">拿一半 ${Math.round(d.max * 0.6)} 分</button>
                    <button type="button" class="btn btn-outline btn-sm" data-sp-essay-i="${d.i}" data-sp-essay-pts="0">不会 0 分</button>
                  </div>
                </div>`).join('')}

              <div class="list-stack mt-12">
                ${details
                  .map((d) => {
                    let userAnsText = '未作答';
                    let rightAnsText = '';
                    if (d.q.type === 1) {
                      if (typeof answers[d.i] === 'number') userAnsText = OPT_KEYS[answers[d.i]] || '已选';
                      rightAnsText = OPT_KEYS[d.q.ans] || '';
                    } else if (d.q.type === 2) {
                      const picked = answers[d.i] instanceof Set ? Array.from(answers[d.i]).sort((a, b) => a - b) : [];
                      if (picked.length) userAnsText = picked.map((x) => OPT_KEYS[x]).join('');
                      rightAnsText = (d.q.ans || []).map((x) => OPT_KEYS[x]).join('');
                    } else if (d.q.type === 3) {
                      if (typeof answers[d.i] === 'string' && answers[d.i].trim()) userAnsText = answers[d.i].trim();
                      rightAnsText = d.q.ansDisplay || '';
                    } else {
                      userAnsText = typeof essayJudges[d.i] === 'number' ? `自评 ${essayJudges[d.i]} 分` : '待自评';
                      rightAnsText = d.q.ans || '';
                    }
                    return `
                  <div class="detail-item ${d.status === 'wrong' ? 'pitfall' : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                      <strong>第 ${d.i + 1} 题 · ${escapeHtml(d.q.topic || '保分题')}（${d.earned}/${d.max} 分）</strong>
                      <span class="badge ${d.sec >= (d.q.type === 4 ? 480 : 120) ? 'badge-err' : 'badge-muted'} num">${d.sec} 秒</span>
                    </div>
                    <div style="font-size:13.5px;line-height:1.65;margin-bottom:6px;">${renderRichText(d.q.q || '')}</div>
                    <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:6px;">
                      你的作答：<strong>${escapeHtml(userAnsText)}</strong> · 官方答案：<strong>${d.q.type >= 3 ? renderRichText(rightAnsText) : escapeHtml(rightAnsText)}</strong>
                    </div>
                    <div style="font-size:13px;">${renderRichText(d.q.exp || (d.q.steps || []).join('；') || '')}</div>
                  </div>`;
                  })
                  .join('')}
              </div>

              <div class="btn-row mt-12">
                ${realWrongs.length && !batchAddedWrong
                  ? `<button type="button" class="btn btn-primary btn-sm" id="sp-add-wrongs">将 ${realWrongs.length} 道错题一键入错题本</button>`
                  : ''}
                <button type="button" class="btn btn-soft btn-sm" id="sp-again">再来一卷</button>
                <button type="button" class="btn btn-outline btn-sm" id="sp-done">完成返回</button>
              </div>
            </div>
          </div>
        </div>
      `;

      hydratePendingMath(root);
      root.querySelector('#sprint-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#sp-done')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#sp-again')?.addEventListener('click', () => { sfx.tap(); phase = 'setup'; render(); });
      root.querySelectorAll('[data-sp-fill-ok]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.correct();
          fillJudges[Number(btn.dataset.spFillOk)] = true;
          if (mode !== 'weekend') store.recordSprint(gradePaper().totalScore, usedSec, { id: currentRunId, mode });
          render();
        });
      });
      root.querySelectorAll('[data-sp-fill-no]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.wrong();
          fillJudges[Number(btn.dataset.spFillNo)] = false;
          if (mode !== 'weekend') store.recordSprint(gradePaper().totalScore, usedSec, { id: currentRunId, mode });
          render();
        });
      });
      root.querySelectorAll('[data-sp-essay-i]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.tap();
          essayJudges[Number(btn.dataset.spEssayI)] = Number(btn.dataset.spEssayPts);
          render();
        });
      });
      root.querySelector('#sp-add-wrongs')?.addEventListener('click', () => {
        realWrongs.forEach((d) => store.recordDrill(d.q.id, false, 'no_idea'));
        batchAddedWrong = true;
        sfx.tap();
        ctx?.toast(`已将 ${realWrongs.length} 道真题错题加入错题 Boss 本`);
        render();
      });
      return;
    }

    // Running phase
    const q = paper[idx];
    const qTypeLabel = { 1: '单选 · 5分', 2: '多选 · 6分', 3: '填空 · 5分', 4: `解答 · ${q.score || 13}分` }[q.type] || '5分';
    const isAnswered = (i) => {
      const a = answers[i];
      if (a instanceof Set) return a.size > 0;
      if (typeof a === 'string') return a.trim().length > 0;
      return a !== null && a !== undefined;
    };

    let bodyHtml = '';
    if (q.type === 1) {
      bodyHtml = `
        <div class="opt-list">
          ${q.opts
            .map((opt, i) => `<button type="button" class="opt-btn ${answers[idx] === i ? 'selected' : ''}" data-sp-single="${i}"><span class="opt-key">${OPT_KEYS[i]}</span><span>${renderRichText(opt)}</span></button>`)
            .join('')}
        </div>`;
    } else if (q.type === 2) {
      const set = answers[idx] instanceof Set ? answers[idx] : new Set();
      bodyHtml = `
        <div class="section-hint mt-8">新高考多选：全对 6 分，漏选 3 分，错选 0 分</div>
        <div class="opt-list">
          ${q.opts
            .map((opt, i) => `<button type="button" class="opt-btn ${set.has(i) ? 'selected' : ''}" data-sp-multi="${i}"><span class="opt-key">${OPT_KEYS[i]}</span><span>${renderRichText(opt)}</span></button>`)
            .join('')}
        </div>`;
    } else if (q.type === 3) {
      bodyHtml = `
        <div class="mt-12">
          <input id="sp-fill-input" class="field-input" type="text" placeholder="写下你的填空答案（交卷后自动数学等价判分）" value="${escapeHtml(typeof answers[idx] === 'string' ? answers[idx] : '')}">
          ${renderMathKeypadHtml('sp-fill-input')}
        </div>`;
    } else {
      bodyHtml = `
        <div class="info-box mt-12">
          <div class="info-box-title">解答题纸笔演算提示</div>
          <div>请先在纸质草稿纸或右上「草稿纸」上完整写出推导过程，交卷后系统将展示官方踩点步骤供自评打分。</div>
        </div>`;
    }

    const sheetCols = paper.length > 8 ? 7 : 8;
    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="sprint-close" aria-label="退出">${icon('x', 18)}</button>
          <span class="sprint-clock num ${remaining <= 180 ? 'urgent' : ''}" id="sprint-clock">${formatClock(remaining)}</span>
          <button type="button" class="top-pill-btn" id="sp-scratch" style="height:32px;padding:0 10px;">${icon('pen', 13)} 草稿纸</button>
          <button type="button" class="btn btn-primary btn-sm" id="sp-submit-paper" style="min-height:32px;padding:4px 12px;">交卷</button>
        </div>

        <div class="sprint-sheet" style="grid-template-columns:repeat(${sheetCols}, 1fr);">
          ${paper
            .map((_, i) => `<button type="button" class="sprint-num ${i === idx ? 'current' : ''} ${isAnswered(i) ? 'done' : ''}" data-sp-jump="${i}">${i + 1}</button>`)
            .join('')}
        </div>

        <div class="challenge-body">
          <div class="card">
            <div class="section-head">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span class="badge badge-primary">第 ${idx + 1} 题 · ${qTypeLabel}</span>
                <span class="badge badge-muted">${escapeHtml(q.topic || '保分考点')}</span>
              </div>
              <span class="section-hint num">${idx + 1}/${paper.length}</span>
            </div>
            <div style="font-size:15.5px;line-height:1.75;margin-top:6px;">${renderRichText(q.q)}</div>
            ${bodyHtml}
            <div class="btn-row mt-12">
              <button type="button" class="btn btn-outline btn-sm" id="sp-prev" ${idx <= 0 ? 'disabled style="opacity:.45;"' : ''}>← 上一题</button>
              ${idx < paper.length - 1
                ? '<button type="button" class="btn btn-soft btn-sm" id="sp-next">下一题 →</button>'
                : '<button type="button" class="btn btn-primary btn-sm" id="sp-finish-bottom">全部答完，立即交卷</button>'}
            </div>
          </div>
        </div>
      </div>
    `;

    hydratePendingMath(root);
    const saveFillIfAny = () => {
      const inp = root.querySelector('#sp-fill-input');
      if (inp) answers[idx] = inp.value.trim();
    };

    root.querySelector('#sprint-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#sp-scratch')?.addEventListener('click', () => { sfx.tap(); openScratchpad(); });
    root.querySelector('#sp-submit-paper')?.addEventListener('click', () => { sfx.tap(); saveFillIfAny(); confirmSubmit(); });
    root.querySelector('#sp-finish-bottom')?.addEventListener('click', () => { sfx.tap(); saveFillIfAny(); confirmSubmit(); });

    root.querySelectorAll('[data-sp-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        saveFillIfAny();
        commitQuestionTime();
        idx = Number(btn.dataset.spJump);
        render();
      });
    });
    root.querySelector('#sp-prev')?.addEventListener('click', () => {
      if (idx > 0) { sfx.tap(); saveFillIfAny(); commitQuestionTime(); idx -= 1; render(); }
    });
    root.querySelector('#sp-next')?.addEventListener('click', () => {
      if (idx < paper.length - 1) { sfx.tap(); saveFillIfAny(); commitQuestionTime(); idx += 1; render(); }
    });
    root.querySelectorAll('[data-sp-single]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        answers[idx] = Number(btn.dataset.spSingle);
        render();
      });
    });
    root.querySelectorAll('[data-sp-multi]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        if (!(answers[idx] instanceof Set)) answers[idx] = new Set();
        const k = Number(btn.dataset.spMulti);
        if (answers[idx].has(k)) answers[idx].delete(k);
        else answers[idx].add(k);
        render();
      });
    });
    root.querySelector('#sp-fill-input')?.addEventListener('input', (e) => {
      answers[idx] = e.target.value.trim();
    });
    bindMathKeypad(root);
  };

  render();
}
