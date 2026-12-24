/**
 * 错题 Boss 一键连战模式（v1.14.0）
 * 一次拉起最多 5 只待消错题 Boss 连续攻克：覆盖单选/多选/填空自动判分，连对 2 次当场 KO 放烟花
 */

import { getChapterMeta, loadAllGrades } from '../data-loader.js';
import { bindMathKeypad, checkMathAnswer, renderMathKeypadHtml } from '../math-eval.js';
import { escapeHtml, hydratePendingMath, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { openScratchpad } from './scratchpad.js';
import { burstConfetti, sfx } from './sfx.js';

const OPT_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

export async function openBossRushModal({ ctx, onFinish } = {}) {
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
        <button type="button" class="close-btn" id="br-load-close" aria-label="关闭">${icon('x', 18)}</button>
        <span style="font-size:15px;font-weight:700;">错题 Boss 连战清理</span>
        <span class="badge badge-muted">集结中…</span>
      </div>
      <div class="card empty-state">正在集结当前待清错题 Boss…</div>
    </div>
  `;
  root.querySelector('#br-load-close')?.addEventListener('click', () => { sfx.tap(); close(); });

  const { allDrills, allGaokaoReal } = await loadAllGrades();
  if (closedEarly) return;

  const state0 = store.getState();
  const pool = [...allGaokaoReal, ...allDrills]
    .filter((q) => (q.type === 1 || q.type === 2 || q.type === 3) && state0.drillRecords[q.id]?.wrongActive)
    .sort((a, b) => {
      // 残血（还差 1 击 KO）优先出场，爽感拉满
      const hpA = state0.drillRecords[a.id]?.consecutiveCorrect === 1 ? 1 : 2;
      const hpB = state0.drillRecords[b.id]?.consecutiveCorrect === 1 ? 1 : 2;
      return hpA - hpB;
    })
    .slice(0, 5);

  const run = {
    queue: pool,
    idx: 0,
    koCount: 0,
    hitCount: 0,
    submitted: false,
    lastRight: false,
    lastKo: false,
    pickedSingle: null,
    pickedMulti: new Set(),
    fillText: ''
  };

  const render = () => {
    if (run.queue.length === 0) {
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="br-close" aria-label="关闭">${icon('x', 18)}</button>
            <span style="font-size:15px;font-weight:700;">错题 Boss 连战</span>
            <span class="badge badge-ok">已清空</span>
          </div>
          <div class="challenge-stage">
            <div class="card" style="text-align:center;">
              <div style="width:54px;height:54px;border-radius:16px;margin:0 auto 12px;background:var(--ok-bg);color:var(--ok-text);display:flex;align-items:center;justify-content:center;">
                ${icon('trophy', 28)}
              </div>
              <h3 class="section-title">目前没有可连战的选填错题 Boss！</h3>
              <p class="section-hint mt-8">去「阶梯熟练度冲分」或「15 分钟保分冲刺」练一轮，算错的题会自动集结到这里等你 KO。</p>
              <button type="button" class="btn btn-cta mt-12" id="br-close-btn">返回</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('#br-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#br-close-btn')?.addEventListener('click', () => { sfx.tap(); close(); });
      return;
    }

    if (run.idx >= run.queue.length) {
      sfx.victory();
      if (run.koCount > 0) burstConfetti();
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="br-close" aria-label="关闭">${icon('x', 18)}</button>
            <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:100%;background:var(--ok-text);"></div></div>
            <span class="badge badge-ok">连战结算</span>
          </div>
          <div class="challenge-stage">
            <div class="card" style="text-align:center;">
              <div style="width:56px;height:56px;border-radius:18px;margin:0 auto 12px;background:var(--ok-bg);color:var(--ok-text);display:flex;align-items:center;justify-content:center;">
                ${icon('trophy', 28)}
              </div>
              <h3 class="section-title" style="font-size:19px;">本轮错题 Boss 连战完成！</h3>
              <div class="stats-grid mt-12">
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--primary);">${run.queue.length}</div>
                  <div class="stat-label">交战 Boss</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--ok-text);">${run.hitCount}</div>
                  <div class="stat-label">命中打血</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--err-text);">${run.koCount}</div>
                  <div class="stat-label">当场 KO</div>
                </div>
              </div>
              <button type="button" class="btn btn-cta mt-12" id="br-close-btn">收工返回</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('#br-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#br-close-btn')?.addEventListener('click', () => { sfx.tap(); close(); });
      return;
    }

    const q = run.queue[run.idx];
    const rec = store.getState().drillRecords[q.id];
    const hp = !rec?.wrongActive ? 0 : (rec.consecutiveCorrect === 1 ? 1 : 2);
    const ch = getChapterMeta(q.chapterId);
    const pct = Math.max(12, Math.round(((run.idx + (run.submitted ? 1 : 0)) / run.queue.length) * 100));

    let interactiveHtml = '';
    if (q.type === 1) {
      interactiveHtml = `
        <div class="opt-list">
          ${(q.opts || []).map((opt, i) => {
            let cls = '';
            if (run.submitted) {
              if (i === q.ans) cls = 'correct';
              else if (i === run.pickedSingle) cls = 'wrong';
            }
            return `<button type="button" class="opt-btn ${cls}" data-br-single="${i}" ${run.submitted ? 'disabled' : ''}>
              <span class="opt-key">${OPT_KEYS[i]}</span>
              <span>${renderRichText(opt)}</span>
            </button>`;
          }).join('')}
        </div>`;
    } else if (q.type === 2) {
      const ansSet = new Set(q.ans || []);
      interactiveHtml = `
        <div class="section-hint mt-8">多选题：全对才算命中打血</div>
        <div class="opt-list">
          ${(q.opts || []).map((opt, i) => {
            let cls = run.pickedMulti.has(i) ? 'selected' : '';
            if (run.submitted) {
              if (ansSet.has(i)) cls = 'correct';
              else if (run.pickedMulti.has(i)) cls = 'wrong';
            }
            return `<button type="button" class="opt-btn ${cls}" data-br-multi="${i}" ${run.submitted ? 'disabled' : ''}>
              <span class="opt-key">${OPT_KEYS[i]}</span>
              <span>${renderRichText(opt)}</span>
            </button>`;
          }).join('')}
        </div>
        ${!run.submitted ? '<button type="button" class="btn btn-cta mt-12" id="br-submit-multi">发动攻击（提交多选）</button>' : ''}`;
    } else {
      interactiveHtml = `
        <div class="mt-12">
          <input id="br-fill-input" class="field-input" type="text" placeholder="输入填空答案自动判分" value="${escapeHtml(run.fillText)}" ${run.submitted ? 'disabled' : ''}>
          ${!run.submitted ? renderMathKeypadHtml('br-fill-input') : ''}
          ${!run.submitted ? '<button type="button" class="btn btn-cta mt-12" id="br-submit-fill">发动攻击（自动判分）</button>' : ''}
        </div>`;
    }

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="br-close" aria-label="关闭">${icon('x', 18)}</button>
          <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:${pct}%;background:var(--err-text);"></div></div>
          <span class="badge badge-err num">Boss ${run.idx + 1}/${run.queue.length}</span>
          <button type="button" class="top-pill-btn" id="br-scratch" style="height:32px;padding:0 10px;">${icon('pen', 13)} 草稿</button>
        </div>

        <div class="challenge-stage">
          <div class="card">
            <div class="section-head">
              <span class="badge badge-primary">${escapeHtml(ch?.name || q.book || '错题复仇')}</span>
              <span class="hp-hearts">
                <span class="hp-heart ${hp < 1 ? 'lost' : ''}">${icon('heartFill', 16)}</span>
                <span class="hp-heart ${hp < 2 ? 'lost' : ''}">${icon('heartFill', 16)}</span>
              </span>
            </div>

            <div style="font-size:15.5px;line-height:1.75;margin-top:6px;">${renderRichText(q.q)}</div>
            ${interactiveHtml}

            ${run.submitted
              ? `<div class="feedback-banner ${run.lastRight ? 'ok' : 'err'} reveal mt-12">
                   <div style="font-weight:700;margin-bottom:4px;">
                     ${run.lastKo
                       ? 'KO 击杀！连续 2 次答对，已彻底移出错题本！'
                       : run.lastRight
                         ? '漂亮！打掉 Boss 1 格血，再对 1 次即可彻底 KO！'
                         : 'Boss 回满 2 格血了，先看懂下面思路下次再战！'}
                   </div>
                   ${q.type === 3 ? `<div><strong>标准答案：</strong>${renderRichText(q.ansDisplay || '')}</div>` : ''}
                   <div>${renderRichText(q.exp || '')}</div>
                 </div>
                 <div class="btn-row mt-12">
                   <button type="button" class="btn btn-soft btn-sm" id="br-ask-ai" style="flex:0 0 auto;">${icon('sparkles', 14)} 问 AI</button>
                   <button type="button" class="btn btn-cta" id="br-next" style="flex:1;">
                     ${run.idx < run.queue.length - 1 ? '迎战下一只 Boss →' : '查看连战战果 →'}
                   </button>
                 </div>`
              : ''}
          </div>
        </div>
      </div>
    `;

    hydratePendingMath(root);
    bindMathKeypad(root);

    const applyJudge = (isRight) => {
      run.submitted = true;
      run.lastRight = isRight;
      const res = store.recordDrill(q.id, isRight, isRight ? null : 'no_idea');
      run.lastKo = Boolean(res.cleared);
      if (isRight) {
        run.hitCount += 1;
        if (res.cleared) {
          run.koCount += 1;
          sfx.ko();
          burstConfetti();
        } else {
          sfx.correct();
        }
      } else {
        sfx.wrong();
      }
      render();
    };

    root.querySelector('#br-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#br-scratch')?.addEventListener('click', () => { sfx.tap(); openScratchpad(); });
    root.querySelector('#br-ask-ai')?.addEventListener('click', () => {
      sfx.tap();
      ctx?.openAiDrawer?.({ topic: q.topic || ch?.name || '', q: q.q, opts: q.opts, ansDisplay: q.ansDisplay || '', exp: q.exp || '' });
    });

    root.querySelectorAll('[data-br-single]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (run.submitted) return;
        const pick = Number(btn.dataset.brSingle);
        run.pickedSingle = pick;
        applyJudge(pick === q.ans);
      });
    });

    root.querySelectorAll('[data-br-multi]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (run.submitted) return;
        sfx.tap();
        const k = Number(btn.dataset.brMulti);
        if (run.pickedMulti.has(k)) run.pickedMulti.delete(k);
        else run.pickedMulti.add(k);
        render();
      });
    });

    root.querySelector('#br-submit-multi')?.addEventListener('click', () => {
      const picked = Array.from(run.pickedMulti).sort((a, b) => a - b);
      const target = [...(q.ans || [])].sort((a, b) => a - b);
      applyJudge(picked.length === target.length && picked.every((v, i) => v === target[i]));
    });

    root.querySelector('#br-submit-fill')?.addEventListener('click', () => {
      const val = root.querySelector('#br-fill-input')?.value?.trim() || '';
      run.fillText = val;
      const res = checkMathAnswer(val, q.ansDisplay || '');
      applyJudge(res.status === 'right');
    });

    root.querySelector('#br-next')?.addEventListener('click', () => {
      sfx.tap();
      run.idx += 1;
      run.submitted = false;
      run.lastRight = false;
      run.lastKo = false;
      run.pickedSingle = null;
      run.pickedMulti = new Set();
      run.fillText = '';
      render();
    });
  };

  render();
}
