/**
 * 遗忘曲线每日回炉系统（SRS：1 → 3 → 7 → 14 → 30 天 · v1.13.0）
 * 统一调度已通关微课（现场抽换数变式）、已掌握公式（拼积木重验）与历史错题，对抗遗忘曲线
 */

import { getDrillById, getFormulaById, getHighschoolLessonById, getJuniorLessonById, loadAllGrades } from '../data-loader.js';
import { bindMathKeypad, checkMathAnswer, renderMathKeypadHtml } from '../math-eval.js';
import { checkFormulaPuzzle, escapeHtml, hydratePendingMath, renderDisplayMath, renderRichText } from '../math-render.js';
import { getImageDataUrl } from '../media-db.js';
import { SRS_INTERVAL_DAYS, store } from '../store.js';
import { icon } from './icons.js';
import { burstConfetti, sfx } from './sfx.js';
import { generateVariantForLesson } from './variant-gen.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function openReviewModal({ ctx, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  let closedEarly = false;
  const close = () => {
    closedEarly = true;
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  root.innerHTML = `
    <div class="challenge-shell">
      <div class="challenge-top">
        <button type="button" class="close-btn" id="rev-load-close" aria-label="关闭">${icon('x', 18)}</button>
        <span style="font-size:15px;font-weight:700;">遗忘曲线每日回炉</span>
        <span class="badge badge-muted">排期中…</span>
      </div>
      <div class="card empty-state">正在整理今日到期知识点…</div>
    </div>
  `;
  root.querySelector('#rev-load-close')?.addEventListener('click', () => { sfx.tap(); close(); });

  await loadAllGrades();
  if (closedEarly) return;

  const buildQueue = (allowAhead = false) => {
    const summary = store.getReviewSummary();
    const rawItems = allowAhead ? summary.allSorted.slice(0, 5) : store.getDueReviews().slice(0, 6);
    const tasks = [];
    for (const item of rawItems) {
      if (item.kind === 'lesson') {
        const meta = getJuniorLessonById(item.id) || getHighschoolLessonById(item.id);
        if (!meta) continue;
        const variant = generateVariantForLesson(item.id);
        tasks.push({
          key: item.key,
          kind: 'lesson',
          stage: item.stage || 0,
          title: meta.title,
          badge: '微课换数回炉',
          q: variant.q,
          opts: variant.opts,
          ans: variant.ans,
          exp: variant.exp
        });
      } else if (item.kind === 'formula') {
        const f = getFormulaById(item.id);
        if (!f || !f.puzzle) continue;
        tasks.push({
          key: item.key,
          kind: 'formula',
          stage: item.stage || 0,
          title: f.title,
          badge: '公式拼积木回炉',
          formula: f.formula,
          puzzle: f.puzzle,
          bank: shuffle([...f.puzzle.answer, ...f.puzzle.distractors])
        });
      } else if (item.kind === 'drill') {
        const d = getDrillById(item.id);
        if (!d || (d.type !== 1 && d.type !== 3)) continue;
        tasks.push({
          key: item.key,
          kind: 'drill',
          stage: item.stage || 0,
          title: d.topic || d.book || '历史错题回炉',
          badge: d.type === 3 ? '错题填空回炉' : '错题单选回炉',
          drill: d
        });
      } else if (item.kind === 'custom') {
        const cw = (store.getState().customWrongs || []).find((x) => x.id === item.id);
        if (!cw) continue;
        tasks.push({
          key: item.key,
          kind: 'custom',
          stage: item.stage || 0,
          title: cw.title || '校内拍照错题',
          badge: '校内拍图错题回炉',
          customItem: cw,
          photoUrl: null,
          photoLoaded: !cw.hasImage,
          showHint: false
        });
      }
    }
    return { tasks, summary };
  };

  let state = {
    queue: [],
    summary: null,
    idx: 0,
    passedCount: 0,
    answered: false,
    passed: false,
    nextDays: 1,
    pickedOpt: null,
    pickedSlots: [],
    fillText: ''
  };

  const init = (allowAhead = false) => {
    const { tasks, summary } = buildQueue(allowAhead);
    state = {
      queue: tasks,
      summary,
      idx: 0,
      passedCount: 0,
      answered: false,
      passed: false,
      nextDays: 1,
      pickedOpt: null,
      pickedSlots: [],
      fillText: ''
    };
  };

  init(false);

  const render = () => {
    // 1. 无到期项：空态或提前复习入口
    if (state.queue.length === 0) {
      const hasScheduled = state.summary.totalScheduled > 0;
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="rev-close" aria-label="关闭">${icon('x', 18)}</button>
            <div style="flex:1;min-width:0;">
              <div style="font-size:15px;font-weight:700;">遗忘曲线每日回炉</div>
              <div class="section-hint">间隔复习：1 → 3 → 7 → 14 → 30 天</div>
            </div>
            <span class="badge badge-ok">已清零</span>
          </div>
          <div class="challenge-stage">
            <div class="card" style="text-align:center;">
              <div style="width:54px;height:54px;border-radius:16px;margin:0 auto 12px;background:var(--ok-bg);color:var(--ok-text);display:flex;align-items:center;justify-content:center;">
                ${icon('checkCircle', 28)}
              </div>
              <h3 class="section-title" style="font-size:18px;">${hasScheduled ? '今日到期回炉已全部清空！' : '回炉队列还是空的'}</h3>
              <p class="section-hint mt-8">
                ${hasScheduled
                  ? `当前共有 ${state.summary.totalScheduled} 项已学知识点在遗忘曲线保护中，最近一批将在 ${state.summary.nextDueDays || 1} 天后到期提醒。`
                  : '每通关 1 节互动微课、记牢 1 张公式卡或刷过错题，系统会自动按 1/3/7/14 天把它排进回炉日程。'}
              </p>
              <div class="btn-row mt-12">
                ${hasScheduled
                  ? '<button type="button" class="btn btn-cta" id="rev-ahead">提前抽 3–5 项巩固一下 →</button>'
                  : '<button type="button" class="btn btn-cta" id="rev-go-lesson">先去学 1 节 2 分钟互动微课</button>'}
                <button type="button" class="btn btn-outline btn-block" id="rev-done-close">返回首页</button>
              </div>
            </div>
          </div>
        </div>
      `;
      root.querySelector('#rev-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#rev-done-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#rev-ahead')?.addEventListener('click', () => {
        sfx.tap();
        init(true);
        render();
      });
      root.querySelector('#rev-go-lesson')?.addEventListener('click', () => {
        sfx.tap();
        close();
        ctx?.openJuniorLesson?.();
      });
      return;
    }

    // 2. 完成本轮回炉
    if (state.idx >= state.queue.length) {
      sfx.victory();
      burstConfetti();
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="rev-close" aria-label="关闭">${icon('x', 18)}</button>
            <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:100%;background:var(--ok-text);"></div></div>
            <span class="badge badge-ok">已完成</span>
          </div>
          <div class="challenge-stage">
            <div class="card" style="text-align:center;">
              <div style="width:56px;height:56px;border-radius:18px;margin:0 auto 12px;background:var(--ok-bg);color:var(--ok-text);display:flex;align-items:center;justify-content:center;">
                ${icon('trophy', 28)}
              </div>
              <h3 class="section-title" style="font-size:19px;">本轮记忆巩固完成！</h3>
              <p class="section-hint mt-8">共回炉 ${state.queue.length} 项，稳过 ${state.passedCount} 项。稳过的知识点已自动拉长复习间隔，薄弱项将在明天优先重现。</p>
              <button type="button" class="btn btn-cta mt-12" id="rev-done-close">收工返回首页</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('#rev-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#rev-done-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      return;
    }

    // 3. 当前回炉项
    const task = state.queue[state.idx];
    const pct = Math.round(((state.idx + (state.answered ? 1 : 0)) / state.queue.length) * 100);
    const stageLabel = `记忆阶梯 ${Math.min(task.stage + 1, SRS_INTERVAL_DAYS.length)}/${SRS_INTERVAL_DAYS.length}`;

    let bodyHtml = '';
    if (task.kind === 'lesson' || (task.kind === 'drill' && task.drill.type === 1)) {
      const qText = task.kind === 'lesson' ? task.q : task.drill.q;
      const opts = task.kind === 'lesson' ? task.opts : task.drill.opts;
      const ans = task.kind === 'lesson' ? task.ans : task.drill.ans;
      bodyHtml = `
        <div style="font-size:15.5px;line-height:1.75;margin-top:8px;">${renderRichText(qText)}</div>
        <div class="opt-list">
          ${opts.slice(0, 4).map((opt, i) => {
            let cls = '';
            if (state.answered) {
              if (i === ans) cls = 'correct';
              else if (i === state.pickedOpt) cls = 'wrong';
            }
            return `<button type="button" class="opt-btn ${cls}" data-rev-opt="${i}" ${state.answered ? 'disabled' : ''}>
              <span class="opt-key">${OPT_KEYS[i]}</span>
              <span>${renderRichText(opt)}</span>
            </button>`;
          }).join('')}
        </div>
      `;
    } else if (task.kind === 'formula') {
      const pz = task.puzzle;
      bodyHtml = `
        <p class="mt-8 mb-0" style="font-size:14.5px;font-weight:600;">${renderRichText(pz.prompt)}</p>
        <div class="puzzle-slots">
          ${Array.from({ length: pz.answer.length }).map((_, i) => {
            const bIdx = state.pickedSlots[i];
            const piece = bIdx !== undefined ? task.bank[bIdx] : null;
            const cls = state.answered ? (state.passed ? 'ok' : 'err') : (piece ? '' : 'empty');
            return `<button type="button" class="puzzle-slot ${cls}" data-rev-unpick="${i}" ${!piece || state.answered ? 'disabled' : ''}>${piece ? renderRichText(piece) : `空位 ${i + 1}`}</button>`;
          }).join('')}
        </div>
        <div class="puzzle-bank">
          ${task.bank.map((piece, i) => {
            const used = state.pickedSlots.includes(i);
            return `<button type="button" class="puzzle-chip ${used ? 'used' : ''}" data-rev-pick="${i}" ${state.answered ? 'disabled' : ''}>${renderRichText(piece)}</button>`;
          }).join('')}
        </div>
        ${!state.answered
          ? `<button type="button" class="btn btn-cta mt-12" id="rev-check-puzzle" ${state.pickedSlots.length < pz.answer.length ? 'disabled style="opacity:.45;"' : ''}>核对公式</button>`
          : ''}
      `;
    } else if (task.kind === 'drill' && task.drill.type === 3) {
      bodyHtml = `
        <div style="font-size:15.5px;line-height:1.75;margin-top:8px;">${renderRichText(task.drill.q)}</div>
        <div class="mt-12">
          <input id="rev-fill-input" class="field-input" type="text" placeholder="输入填空答案" value="${escapeHtml(state.fillText)}" ${state.answered ? 'disabled' : ''}>
          ${!state.answered ? renderMathKeypadHtml('rev-fill-input') : ''}
          ${!state.answered ? '<button type="button" class="btn btn-cta mt-12" id="rev-check-fill">提交并自动判分</button>' : ''}
        </div>
      `;
    } else if (task.kind === 'custom') {
      const cw = task.customItem;
      bodyHtml = `
        ${cw.hasImage ? `
          <div id="rev-custom-photo-box" style="margin-top:10px;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--surface-sub);min-height:96px;display:flex;align-items:center;justify-content:center;">
            ${task.photoUrl
              ? `<img src="${task.photoUrl}" alt="校内错题原图" style="width:100%;max-height:300px;object-fit:contain;display:block;background:#fff;">`
              : `<span class="section-hint" style="padding:18px;">${task.photoLoaded ? '未在本机找到该题原图（可能由口令跨机导入）' : '正在从本机 IndexedDB 读取原图…'}</span>`}
          </div>` : ''}
        ${!state.answered ? `
          ${(cw.answer || cw.note) ? `
            <button type="button" class="btn btn-outline btn-sm mt-10" id="rev-custom-toggle">
              ${task.showHint ? '隐藏参考答案与笔记' : '查看参考答案与笔记'}
            </button>
            ${task.showHint ? `
              <div class="card card-flat mt-8" style="font-size:13.5px;line-height:1.65;">
                ${cw.answer ? `<div><strong>答案：</strong>${renderRichText(cw.answer)}</div>` : ''}
                ${cw.note ? `<div class="mt-4"><strong>笔记：</strong>${renderRichText(cw.note)}</div>` : ''}
              </div>` : ''}
          ` : ''}
          <div class="section-hint mt-10">在草稿纸上独立重做一遍后，如实点击自评：</div>
          <div class="btn-row mt-8" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" class="btn btn-primary" id="rev-custom-pass">独立做对了</button>
            <button type="button" class="btn btn-outline" id="rev-custom-fail" style="color:var(--err-text);border-color:var(--err-border);">还是卡壳</button>
          </div>
        ` : ''}
      `;
    }

    const expHtml = task.kind === 'lesson'
      ? renderRichText(task.exp || '')
      : task.kind === 'formula'
        ? renderDisplayMath(task.formula)
        : task.kind === 'custom'
          ? `${task.customItem.answer ? `<div><strong>参考答案：</strong>${renderRichText(task.customItem.answer)}</div>` : ''}${task.customItem.note ? `<div class="mt-4"><strong>错因笔记：</strong>${renderRichText(task.customItem.note)}</div>` : (!task.customItem.answer ? '已同步更新该校内错题的回炉排期。' : '')}`
          : renderRichText(task.drill?.exp || '');

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="rev-close" aria-label="关闭">${icon('x', 18)}</button>
          <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:${Math.max(12, pct)}%;"></div></div>
          <span class="badge badge-primary num">${state.idx + 1} / ${state.queue.length}</span>
        </div>

        <div class="challenge-stage">
          <div class="card">
            <div class="section-head" style="margin-bottom:6px;">
              <span class="badge badge-primary">${escapeHtml(task.badge)}</span>
              <span class="badge badge-muted">${stageLabel}</span>
            </div>
            <div style="font-size:14px;font-weight:700;color:var(--text-muted);">${renderRichText(task.title)}</div>

            ${bodyHtml}

            ${state.answered
              ? `<div class="feedback-banner ${state.passed ? 'ok' : 'err'} reveal mt-12">
                   <div style="font-weight:700;margin-bottom:4px;">
                     ${state.passed
                       ? `记牢啦！遗忘曲线升级 → 下次回炉延后至 ${state.nextDays} 天后`
                       : '有点生疏没关系，已重置为明天优先回炉！'}
                   </div>
                   <div>${expHtml}</div>
                 </div>
                 <button type="button" class="btn btn-cta mt-12" id="rev-next">
                   ${state.idx < state.queue.length - 1 ? '下一项回炉 →' : '查看本轮巩固报告 →'}
                 </button>`
              : ''}
          </div>
        </div>
      </div>
    `;

    hydratePendingMath(root);
    bindMathKeypad(root);

    const commitResult = (passed) => {
      state.answered = true;
      state.passed = passed;
      if (passed) {
        state.passedCount += 1;
        sfx.correct();
      } else {
        sfx.wrong();
      }
      if (task.kind === 'custom' && task.customItem) {
        store.recordCustomWrongAttempt(task.customItem.id, passed);
      }
      const res = store.recordReviewResult(task.key, passed);
      state.nextDays = res?.intervalDays || 1;
      render();
    };

    if (task.kind === 'custom' && task.customItem?.hasImage && !task.photoLoaded) {
      task.photoLoaded = true;
      getImageDataUrl(task.customItem.id).then((url) => {
        task.photoUrl = url || null;
        if (!closedEarly && state.queue[state.idx] === task) render();
      }).catch(() => {});
    }

    root.querySelector('#rev-custom-toggle')?.addEventListener('click', () => {
      sfx.tap();
      task.showHint = !task.showHint;
      render();
    });
    root.querySelector('#rev-custom-pass')?.addEventListener('click', () => {
      if (!state.answered) commitResult(true);
    });
    root.querySelector('#rev-custom-fail')?.addEventListener('click', () => {
      if (!state.answered) commitResult(false);
    });

    root.querySelector('#rev-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelectorAll('[data-rev-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.answered) return;
        const picked = Number(btn.dataset.revOpt);
        const ans = task.kind === 'lesson' ? task.ans : task.drill.ans;
        state.pickedOpt = picked;
        commitResult(picked === ans);
      });
    });

    root.querySelectorAll('[data-rev-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.answered) return;
        const i = Number(btn.dataset.revPick);
        if (!state.pickedSlots.includes(i) && state.pickedSlots.length < task.puzzle.answer.length) {
          sfx.tap();
          state.pickedSlots.push(i);
          render();
        }
      });
    });

    root.querySelectorAll('[data-rev-unpick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.answered) return;
        sfx.tap();
        state.pickedSlots.splice(Number(btn.dataset.revUnpick), 1);
        render();
      });
    });

    root.querySelector('#rev-check-puzzle')?.addEventListener('click', () => {
      const texts = state.pickedSlots.map((bIdx) => task.bank[bIdx]);
      const ok = checkFormulaPuzzle(task.puzzle, texts);
      commitResult(ok);
    });

    root.querySelector('#rev-check-fill')?.addEventListener('click', () => {
      const val = root.querySelector('#rev-fill-input')?.value?.trim() || '';
      state.fillText = val;
      const checked = checkMathAnswer(val, task.drill?.ansDisplay || '');
      commitResult(checked.status === 'right');
    });

    root.querySelector('#rev-next')?.addEventListener('click', () => {
      sfx.tap();
      state.idx += 1;
      state.answered = false;
      state.passed = false;
      state.pickedOpt = null;
      state.pickedSlots = [];
      state.fillText = '';
      render();
    });
  };

  render();
}
