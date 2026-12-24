/**
 * 15 分钟新高考选填保分限时冲刺（v1.10.0）
 * 标准 41 分保分小卷：6 单选(30分) + 1 多选(6分) + 1 填空(5分)
 * 支持「真题精选卷」与「无限新数字保分卷」、顶部答题卡跳题、单题耗时预警与悬浮草稿纸
 */

import { getGaokaoReal, initCoreData } from '../data-loader.js';
import { bindMathKeypad, checkMathAnswer, renderMathKeypadHtml } from '../math-eval.js';
import { escapeHtml, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { openScratchpad } from './scratchpad.js';
import { burstConfetti, sfx } from './sfx.js';
import { generateVariantSprintSingles } from './variant-gen.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];
const TOTAL_SECONDS = 15 * 60;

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
  let mode = 'real'; // 'real' | 'variant'
  let paper = [];
  let idx = 0;
  let remaining = TOTAL_SECONDS;
  let timerId = null;
  let questionStartAt = 0;
  let answers = [];
  let spentMs = [];
  let fillSelfRight = null;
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
    paper = buildSprintPaper(mode, realList);
    idx = 0;
    remaining = TOTAL_SECONDS;
    answers = paper.map((q) => (q.type === 2 ? new Set() : null));
    spentMs = paper.map(() => 0);
    fillSelfRight = null;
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
        if (fillSelfRight === true) { earned = sc; status = 'right'; }
        else if (fillSelfRight === null) { status = 'pending'; }
      }
      totalScore += earned;
      return { q, i, earned, max: sc, status, sec: Math.round((spentMs[i] || 0) / 1000) };
    });
    return { totalScore, maxScore, details };
  };

  const finishExam = () => {
    commitQuestionTime();
    stopTimer();
    const fillIdx = paper.findIndex((q) => q.type === 3);
    if (fillIdx >= 0) {
      const checked = checkMathAnswer(answers[fillIdx] || '', paper[fillIdx].ansDisplay || '');
      if (checked.status === 'right') fillSelfRight = true;
      else if (checked.status === 'wrong') fillSelfRight = false;
      else fillSelfRight = null;
    }
    phase = 'report';
    const { totalScore } = gradePaper();
    store.recordSprint(totalScore, TOTAL_SECONDS - remaining, { id: currentRunId, mode });
    sfx.victory();
    if (totalScore >= 30) burstConfetti();
    render();
  };

  const confirmSubmit = () => {
    const unanswered = paper.filter((_, i) => {
      const a = answers[i];
      if (a instanceof Set) return a.size === 0;
      if (typeof a === 'string') return a.trim().length === 0;
      return a === null || a === undefined;
    }).length;
    if (unanswered > 0 && !window.confirm(`还有 ${unanswered} 题尚未作答，确定现在交卷吗？`)) {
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
              <span class="badge badge-primary">${icon('timer', 13)} 15 分钟保分限时冲刺</span>
            </div>
          </div>
          <div class="challenge-body">
            <div class="card">
              <div class="section-head">
                <h2 class="section-title">新高考Ⅰ卷 · 选填保分小卷（41 分）</h2>
                <span class="badge badge-ok num">${best.count ? `最高 ${best.score}/41` : '首战'}</span>
              </div>
              <p class="section-hint" style="margin-top:0;">还原考场前 15 分钟黄金节奏：<strong>6 单选（30分）+ 1 多选（6分）+ 1 填空（5分）</strong>。交卷后统一判分并标出耗时超 2 分钟的卡壳题。</p>
              <div class="group-card mt-12">
                <button type="button" class="group-row" id="sprint-start-real">
                  <span class="row-ic ic-amber">${icon('trophy', 18)}</span>
                  <div class="row-body">
                    <div class="row-title">2023–2025 高考真题精选卷</div>
                    <div class="row-sub">随机抽取 8 道官方真题 · 15:00 倒计时</div>
                  </div>
                  <span class="badge badge-primary">开考 ›</span>
                </button>
                <button type="button" class="group-row" id="sprint-start-variant">
                  <span class="row-ic ic-blue">${icon('refresh', 18)}</span>
                  <div class="row-body">
                    <div class="row-title">无限新数字保分模拟卷</div>
                    <div class="row-sub">6 道实时生成全新数字母题 + 2 道真题多选/填空</div>
                  </div>
                  <span class="badge badge-ok">开考 ›</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;

      root.querySelector('#sprint-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#sprint-start-real')?.addEventListener('click', () => { sfx.tap(); startRun('real'); });
      root.querySelector('#sprint-start-variant')?.addEventListener('click', () => { sfx.tap(); startRun('variant'); });
      return;
    }

    if (phase === 'report') {
      const { totalScore, maxScore, details } = gradePaper();
      const usedSec = TOTAL_SECONDS - remaining;
      const slowItems = details.filter((d) => d.sec >= 120);
      const realWrongs = details.filter((d) => d.status !== 'right' && d.status !== 'pending' && d.q.id && d.q.id.startsWith('gk'));

      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="sprint-close" aria-label="关闭">${icon('x', 18)}</button>
            <div style="flex:1;min-width:0;">
              <span class="badge badge-primary">限时冲刺成绩单</span>
            </div>
            <span class="section-hint num">用时 ${formatClock(usedSec)}</span>
          </div>
          <div class="challenge-body">
            <div class="card">
              <div class="section-head">
                <h2 class="section-title">本场保分得分</h2>
                <span class="badge ${totalScore >= 32 ? 'badge-ok' : 'badge-warn'} num" style="font-size:14px;">${totalScore} / ${maxScore} 分</span>
              </div>
              <div class="stats-grid mt-8">
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--ok-text);">${details.filter((d) => d.status === 'right').length}/8</div>
                  <div class="stat-label">全对题数</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--primary);">${formatClock(usedSec)}</div>
                  <div class="stat-label">总耗时</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:${slowItems.length ? 'var(--err-text)' : 'var(--ok-text)'};">${slowItems.length} 题</div>
                  <div class="stat-label">超 2 分钟题</div>
                </div>
              </div>

              ${details.some((d) => d.q.type === 3 && fillSelfRight === null)
                ? `<div class="info-box mt-12">
                     <div class="info-box-title">第 8 题（填空题）请自核对错以计入总分</div>
                     <div class="mt-8">你的填写：<strong>${escapeHtml(answers[7] || '未填')}</strong> · 官方答案：${renderRichText(paper[7]?.ansDisplay || '')}</div>
                     <div class="judge-grid mt-8">
                       <button type="button" class="btn btn-ok-cta" style="white-space:nowrap;" id="sp-fill-right">${icon('check', 15)} 算对了 +5</button>
                       <button type="button" class="btn btn-danger-cta" style="white-space:nowrap;" id="sp-fill-wrong">${icon('x', 15)} 算错了 0</button>
                     </div>
                   </div>`
                : ''}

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
                    } else {
                      if (typeof answers[d.i] === 'string' && answers[d.i].trim()) userAnsText = answers[d.i].trim();
                      rightAnsText = d.q.ansDisplay || '';
                    }
                    return `
                  <div class="detail-item ${d.status === 'wrong' ? 'pitfall' : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                      <strong>第 ${d.i + 1} 题 · ${escapeHtml(d.q.topic || '保分题')}（${d.earned}/${d.max} 分）</strong>
                      <span class="badge ${d.sec >= 120 ? 'badge-err' : 'badge-muted'} num">${d.sec} 秒${d.sec >= 120 ? ' · 偏慢' : ''}</span>
                    </div>
                    <div style="font-size:13.5px;line-height:1.65;margin-bottom:6px;">${renderRichText(d.q.q || '')}</div>
                    <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:6px;">
                      你的作答：<strong>${escapeHtml(userAnsText)}</strong> · 官方答案：<strong>${d.q.type === 3 ? renderRichText(rightAnsText) : escapeHtml(rightAnsText)}</strong>
                    </div>
                    <div style="font-size:13px;">${renderRichText(d.q.exp || '')}</div>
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

      root.querySelector('#sprint-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#sp-done')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#sp-again')?.addEventListener('click', () => { sfx.tap(); phase = 'setup'; render(); });
      root.querySelector('#sp-fill-right')?.addEventListener('click', () => {
        sfx.correct();
        fillSelfRight = true;
        const { totalScore: ns } = gradePaper();
        store.recordSprint(ns, usedSec, { id: currentRunId, mode });
        render();
      });
      root.querySelector('#sp-fill-wrong')?.addEventListener('click', () => {
        sfx.wrong();
        fillSelfRight = false;
        const { totalScore: ns } = gradePaper();
        store.recordSprint(ns, usedSec, { id: currentRunId, mode });
        render();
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
    const qTypeLabel = { 1: '单选 · 5分', 2: '多选 · 6分', 3: '填空 · 5分' }[q.type] || '5分';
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
    } else {
      bodyHtml = `
        <div class="mt-12">
          <input id="sp-fill-input" class="field-input" type="text" placeholder="写下你的填空答案（交卷后自动数学等价判分）" value="${escapeHtml(typeof answers[idx] === 'string' ? answers[idx] : '')}">
          ${renderMathKeypadHtml('sp-fill-input')}
        </div>`;
    }

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="sprint-close" aria-label="退出">${icon('x', 18)}</button>
          <span class="sprint-clock num ${remaining <= 180 ? 'urgent' : ''}" id="sprint-clock">${formatClock(remaining)}</span>
          <button type="button" class="top-pill-btn" id="sp-scratch" style="height:32px;padding:0 10px;">${icon('pen', 13)} 草稿纸</button>
          <button type="button" class="btn btn-primary btn-sm" id="sp-submit-paper" style="min-height:32px;padding:4px 12px;">交卷</button>
        </div>

        <div class="sprint-sheet">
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
              <span class="section-hint num">${idx + 1}/8</span>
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

    root.querySelector('#sprint-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#sp-scratch')?.addEventListener('click', () => { sfx.tap(); openScratchpad(); });
    root.querySelector('#sp-submit-paper')?.addEventListener('click', () => { sfx.tap(); saveFillIfAny(); confirmSubmit(); });
    root.querySelector('#sp-finish-bottom')?.addEventListener('click', () => { sfx.tap(); saveFillIfAny(); confirmSubmit(); });

    const saveFillIfAny = () => {
      const inp = root.querySelector('#sp-fill-input');
      if (inp) answers[idx] = inp.value.trim();
    };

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
