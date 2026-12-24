/**
 * 全屏沉浸式趣味挑战引擎（v1.2.0）
 * 模式 1：今日 3 分钟 5 关微闯关（排雷 + 公式拼积木 + ★基础题混排）
 * 模式 2：60 秒防踩坑排雷闪电战（倒计时快判 + 连击 Combo + 避坑口诀）
 */

import { loadAllGrades, loadTraps } from '../data-loader.js';
import { checkFormulaPuzzle, escapeHtml, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { renderJuniorPills } from './junior-drawer.js';
import { burstConfetti, sfx } from './sfx.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];

let modalRoot = null;
let blitzTimer = null;

function getRoot() {
  if (!modalRoot) modalRoot = document.getElementById('challenge-modal-root');
  return modalRoot;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function closeModal(onFinish) {
  clearInterval(blitzTimer);
  blitzTimer = null;
  const root = getRoot();
  if (root) {
    root.classList.add('hidden');
    root.innerHTML = '';
  }
  document.body.style.overflow = '';
  if (typeof onFinish === 'function') onFinish();
}

/* ==================== 模式 1：今日 5 关微闯关 ==================== */
export async function openDailyChallenge({ gradeId = 'g1', onFinish } = {}) {
  const root = getRoot();
  if (!root) return;

  const [{ allFormulas, allDrills }, traps] = await Promise.all([loadAllGrades(), loadTraps()]);
  const state = store.getState();

  // 1) 挑 1 道排雷题（优先当前学段；新手前几局优先基础前置章节，避免一上来被跨进度三角平移拍懵）
  const gradeTraps = traps.filter((t) => t.grade === gradeId);
  const trapPool = gradeTraps.length ? gradeTraps : traps;
  const isBeginner = !state.diagnostic && Object.keys(state.drillRecords || {}).length < 5;
  const earlyTraps = isBeginner
    ? trapPool.filter((t) => /集合|不等式|函数/.test(t.tag || '') && !/三角|对数|指/.test(t.tag || ''))
    : [];
  const pickedTrap = shuffle(earlyTraps.length ? earlyTraps : trapPool)[0];

  // 2) 挑 1 张待复习公式做拼积木
  const gradeFormulas = allFormulas.filter((f) => f.grade === gradeId && f.puzzle);
  const puzzlePool = gradeFormulas.length ? gradeFormulas : allFormulas.filter((f) => f.puzzle);
  const sortedFormulas = [...puzzlePool].sort((a, b) => {
    const pa = state.formulaProgress[a.id];
    const pb = state.formulaProgress[b.id];
    const sc = (p) => (!p ? 0 : p.status === 'forgot' ? -2 : p.status === 'fuzzy' ? -1 : 1);
    return sc(pa) - sc(pb);
  });
  const pickedFormula = sortedFormulas[0];

  // 3) 挑 3 道单选题（优先当前学段错题 + ★基础题，保证 30 秒必赢心流）
  const singleDrills = allDrills.filter((d) => d.type === 1 && (d.grade === gradeId || gradeId === 'g3'));
  const wrongSingles = singleDrills.filter((d) => state.drillRecords[d.id]?.wrongActive);
  const star1Singles = singleDrills.filter((d) => d.stars === 1 && !state.drillRecords[d.id]?.wrongActive);
  const star2Singles = singleDrills.filter((d) => d.stars === 2);
  const drillPicks = [
    ...shuffle(wrongSingles).slice(0, 1),
    ...shuffle(star1Singles),
    ...shuffle(star2Singles)
  ].slice(0, 3);

  const stages = [];
  if (pickedTrap) stages.push({ kind: 'trap', data: pickedTrap });
  if (pickedFormula) {
    stages.push({
      kind: 'puzzle',
      data: pickedFormula,
      bank: shuffle([...pickedFormula.puzzle.answer, ...pickedFormula.puzzle.distractors])
    });
  }
  drillPicks.forEach((d) => stages.push({ kind: 'drill', data: d }));

  const run = {
    stages,
    idx: 0,
    correct: 0,
    combo: 0,
    maxCombo: 0,
    koCount: 0,
    answered: false,
    isRight: false,
    feedback: '',
    juniorRefs: [],
    pickedSlots: [],
    pickedOpt: null
  };

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const render = () => {
    if (run.idx >= run.stages.length) {
      store.recordDailyChallenge();
      sfx.victory();
      burstConfetti();
      const acc = Math.round((run.correct / Math.max(1, run.stages.length)) * 100);
      const bonus = Math.max(1, run.correct);
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="ch-close">${icon('x', 18)}</button>
            <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:100%;background:var(--ok-text);"></div></div>
          </div>
          <div class="challenge-stage" style="justify-content:center;">
            <div class="card" style="text-align:center;padding:28px 20px;">
              <div style="width:64px;height:64px;border-radius:20px;margin:0 auto 14px;background:var(--ok-bg);color:var(--ok-text);display:flex;align-items:center;justify-content:center;">
                ${icon('trophy', 32)}
              </div>
              <h2 class="section-title" style="font-size:22px;">今日 5 关挑战完成！</h2>
              <p class="section-hint mt-8">节奏拉满，基础保底手感预计 +${bonus} 分</p>
              <div class="stats-grid mt-12">
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--primary);">${acc}%</div>
                  <div class="stat-label">本轮正确率</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--junior-text);">${run.maxCombo}</div>
                  <div class="stat-label">最高连击</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--ok-text);">${run.correct}/${run.stages.length}</div>
                  <div class="stat-label">拿稳关卡</div>
                </div>
              </div>
              ${run.koCount > 0 ? `<div class="badge badge-ok mt-12">本轮直接 KO 消灭 ${run.koCount} 只错题怪！</div>` : ''}
              <button type="button" class="btn btn-cta mt-12" id="ch-finish-btn">收下战果，返回首页</button>
            </div>
          </div>
        </div>
      `;
      root.querySelector('#ch-close')?.addEventListener('click', () => closeModal(onFinish));
      root.querySelector('#ch-finish-btn')?.addEventListener('click', () => closeModal(onFinish));
      return;
    }

    const st = run.stages[run.idx];
    const pct = Math.round((run.idx / run.stages.length) * 100);
    const kindLabel = st.kind === 'trap' ? '防踩坑排雷' : st.kind === 'puzzle' ? '公式拼积木' : '基础思路题';

    let stageBody = '';
    if (st.kind === 'trap') {
      stageBody = `
        <div class="card">
          <span class="badge badge-junior">${escapeHtml(st.data.tag)} · 快速排雷</span>
          <h2 class="section-title mt-12" style="font-size:17px;line-height:1.55;">判断下面这句话有没有坑？</h2>
          <div class="info-box" style="font-size:15.5px;">${renderRichText(st.data.statement)}</div>
          <div class="judge-grid">
            <button type="button" class="btn btn-danger-cta" data-ch-trap="true" ${run.answered ? 'disabled' : ''}>
              ${icon('bolt', 16)} 有坑！
            </button>
            <button type="button" class="btn btn-ok-cta" data-ch-trap="false" ${run.answered ? 'disabled' : ''}>
              ${icon('check', 16)} 没毛病
            </button>
          </div>
        </div>
      `;
    } else if (st.kind === 'puzzle') {
      const targetLen = st.data.puzzle.answer.length;
      stageBody = `
        <div class="card">
          <span class="badge badge-primary">${escapeHtml(st.data.title)} · 公式拼积木</span>
          <p class="mt-8" style="font-size:15px;font-weight:600;margin-bottom:0;">${renderRichText(st.data.puzzle.prompt)}</p>
          <div class="puzzle-slots">
            ${Array.from({ length: targetLen })
              .map((_, i) => {
                const chosenIdx = run.pickedSlots[i];
                const txt = chosenIdx !== undefined ? st.bank[chosenIdx] : null;
                let cls = txt ? '' : 'empty';
                if (run.answered) cls = run.isRight ? 'ok' : 'err';
                return `<button type="button" class="puzzle-slot ${cls}" data-ch-unpick="${i}" ${run.answered || !txt ? 'disabled' : ''}>${txt ? renderRichText(txt) : `第 ${i + 1} 块`}</button>`;
              })
              .join('')}
          </div>
          <div class="puzzle-bank">
            ${st.bank
              .map((piece, idx) => {
                const used = run.pickedSlots.includes(idx);
                return `<button type="button" class="puzzle-chip ${used ? 'used' : ''}" data-ch-pick="${idx}" ${run.answered ? 'disabled' : ''}>${renderRichText(piece)}</button>`;
              })
              .join('')}
          </div>
          ${!run.answered
            ? `<div class="btn-row mt-12">
                 <button type="button" class="btn btn-outline btn-sm" id="ch-puzzle-clear">${icon('undo', 15)} 清空重拼</button>
                 <button type="button" class="btn btn-primary btn-sm" id="ch-puzzle-check" ${run.pickedSlots.length < targetLen ? 'disabled style="opacity:.45;"' : ''}>核对公式</button>
               </div>`
            : ''}
        </div>
      `;
    } else {
      const q = st.data;
      stageBody = `
        <div class="card">
          <div class="section-head">
            <span class="star-badge star-${q.stars}">${'★'.repeat(q.stars)} 基础实战</span>
            <span class="badge badge-muted">${escapeHtml(q.book)}</span>
          </div>
          <div style="font-size:15.5px;line-height:1.7;margin-top:4px;">${renderRichText(q.q)}</div>
          <div class="opt-list">
            ${(q.opts || [])
              .map((opt, i) => {
                let cls = '';
                if (run.answered) {
                  if (i === q.ans) cls = 'correct';
                  else if (i === run.pickedOpt) cls = 'wrong';
                }
                return `
                  <button type="button" class="opt-btn ${cls}" data-ch-opt="${i}" ${run.answered ? 'disabled' : ''}>
                    <span class="opt-key">${OPT_KEYS[i] || i + 1}</span>
                    <span>${renderRichText(opt)}</span>
                  </button>`;
              })
              .join('')}
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="ch-close">${icon('x', 18)}</button>
          <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:${pct}%;"></div></div>
          <span class="combo-pill">${icon('flame', 14)} ${run.combo}</span>
        </div>
        <div class="active-filter-bar" style="margin-bottom:10px;">
          <span>第 ${run.idx + 1} / ${run.stages.length} 关 · ${kindLabel}</span>
          <span class="num">已对 ${run.correct}</span>
        </div>
        <div class="challenge-stage">
          ${stageBody}
          ${run.answered
            ? `<div class="feedback-banner ${run.isRight ? 'ok' : 'err'}">
                 <div style="font-weight:700;margin-bottom:4px;">${run.isRight ? '回答正确！手感在线' : '这题有收获，记住避坑口诀：'}</div>
                 <div>${renderRichText(run.feedback)}</div>
                 ${renderJuniorPills(run.juniorRefs)}
               </div>`
            : ''}
        </div>
        ${run.answered
          ? `<button type="button" class="btn btn-cta" id="ch-next-btn">${run.idx === run.stages.length - 1 ? '查看本轮提分战报' : '下一关 →'}</button>`
          : ''}
      </div>
    `;

    root.querySelector('#ch-close')?.addEventListener('click', () => closeModal(onFinish));

    const finishStage = (isRight, feedback, juniorRefs = [], ko = false) => {
      run.answered = true;
      run.isRight = isRight;
      run.feedback = feedback;
      run.juniorRefs = juniorRefs || [];
      if (isRight) {
        run.correct += 1;
        run.combo += 1;
        run.maxCombo = Math.max(run.maxCombo, run.combo);
        if (ko) {
          run.koCount += 1;
          sfx.ko();
          burstConfetti();
        } else if (run.combo >= 2) {
          sfx.combo(run.combo);
        } else {
          sfx.correct();
        }
      } else {
        run.combo = 0;
        sfx.wrong();
      }
      render();
    };

    root.querySelectorAll('[data-ch-trap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const guess = btn.dataset.chTrap === 'true';
        finishStage(guess === st.data.isTrap, st.data.explain, st.data.juniorRefs);
      });
    });

    root.querySelectorAll('[data-ch-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.chPick);
        if (run.pickedSlots.length < st.data.puzzle.answer.length && !run.pickedSlots.includes(idx)) {
          sfx.tap();
          run.pickedSlots.push(idx);
          render();
        }
      });
    });

    root.querySelectorAll('[data-ch-unpick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotIdx = Number(btn.dataset.chUnpick);
        sfx.tap();
        run.pickedSlots.splice(slotIdx, 1);
        render();
      });
    });

    root.querySelector('#ch-puzzle-clear')?.addEventListener('click', () => {
      sfx.tap();
      run.pickedSlots = [];
      render();
    });

    root.querySelector('#ch-puzzle-check')?.addEventListener('click', () => {
      const pickedTexts = run.pickedSlots.map((i) => st.bank[i]);
      const ok = checkFormulaPuzzle(st.data.puzzle, pickedTexts);
      store.markFormula(st.data.id, ok ? 'mastered' : 'fuzzy');
      finishStage(
        ok,
        ok ? `完美拼出！口诀：${st.data.mnemonic}` : `正确顺序：${st.data.puzzle.answer.join(' → ')}`,
        st.data.juniorRefs
      );
    });

    root.querySelectorAll('[data-ch-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = Number(btn.dataset.chOpt);
        run.pickedOpt = choice;
        const ok = choice === st.data.ans;
        const res = store.recordDrill(st.data.id, ok, ok ? null : 'no_idea');
        finishStage(ok, st.data.exp || '对照思路再看一遍即可拿稳！', st.data.juniorRefs, res.cleared);
      });
    });

    root.querySelector('#ch-next-btn')?.addEventListener('click', () => {
      run.idx += 1;
      run.answered = false;
      run.pickedSlots = [];
      run.pickedOpt = null;
      run.feedback = '';
      render();
    });
  };

  render();
}

/* ==================== 模式 2：60 秒防踩坑排雷闪电战 ==================== */
export async function openTrapBlitz({ gradeId = 'g1', onFinish } = {}) {
  const root = getRoot();
  if (!root) return;

  const allTraps = await loadTraps();
  const preferred = allTraps.filter((t) => t.grade === gradeId);
  const others = allTraps.filter((t) => t.grade !== gradeId);
  const deck = [...shuffle(preferred), ...shuffle(others)];

  const run = {
    deck,
    idx: 0,
    timeLeft: 60,
    score: 0,
    correct: 0,
    total: 0,
    combo: 0,
    maxCombo: 0,
    lastFeedback: null,
    finished: false
  };

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const render = () => {
    if (run.finished || run.idx >= run.deck.length) {
      clearInterval(blitzTimer);
      blitzTimer = null;
      const isNewRecord = store.recordBlitz(run.score, run.maxCombo);
      const best = store.getState().blitzBest;
      sfx.victory();
      burstConfetti();
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="bz-close">${icon('x', 18)}</button>
            <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:100%;background:var(--junior-text);"></div></div>
          </div>
          <div class="challenge-stage" style="justify-content:center;">
            <div class="card" style="text-align:center;padding:28px 20px;">
              <div style="width:64px;height:64px;border-radius:20px;margin:0 auto 14px;background:var(--junior-bg);color:var(--junior-text);display:flex;align-items:center;justify-content:center;">
                ${icon('shieldAlert', 32)}
              </div>
              <h2 class="section-title" style="font-size:22px;">60 秒排雷战报</h2>
              ${isNewRecord ? '<div class="badge badge-ok mt-8">刷新个人最高分！</div>' : `<div class="section-hint mt-8">个人最高记录：${best.score} 分</div>`}
              <div class="stats-grid mt-12">
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--primary);">${run.score}</div>
                  <div class="stat-label">本局得分</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--ok-text);">${run.correct}/${run.total}</div>
                  <div class="stat-label">成功排雷</div>
                </div>
                <div class="stat-box">
                  <div class="stat-value" style="color:var(--junior-text);">${run.maxCombo}</div>
                  <div class="stat-label">最高连击</div>
                </div>
              </div>
              <div class="btn-row mt-12">
                <button type="button" class="btn btn-soft" id="bz-again">再来一局</button>
                <button type="button" class="btn btn-primary" id="bz-done">返回</button>
              </div>
            </div>
          </div>
        </div>
      `;
      root.querySelector('#bz-close')?.addEventListener('click', () => closeModal(onFinish));
      root.querySelector('#bz-done')?.addEventListener('click', () => closeModal(onFinish));
      root.querySelector('#bz-again')?.addEventListener('click', () => openTrapBlitz({ gradeId, onFinish }));
      return;
    }

    const card = run.deck[run.idx];
    const pct = Math.max(0, Math.round((run.timeLeft / 60) * 100));

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="bz-close">${icon('x', 18)}</button>
          <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:${pct}%;background:${run.timeLeft <= 12 ? 'var(--err-text)' : 'var(--primary)'};"></div></div>
          <span class="combo-pill" id="bz-timer">${icon('clock', 14)} ${run.timeLeft}s</span>
        </div>

        <div class="active-filter-bar" style="margin-bottom:10px;">
          <span>得分 <strong class="num" style="color:var(--primary);">${run.score}</strong> · 第 ${run.idx + 1} 题</span>
          <span class="combo-pill" style="padding:2px 8px;">${icon('flame', 13)} ${run.combo} 连击</span>
        </div>

        <div class="challenge-stage">
          <div class="card">
            <span class="badge badge-junior">${escapeHtml(card.tag)} · 60 秒排雷</span>
            <div class="info-box mt-12" style="font-size:16px;line-height:1.7;">
              ${renderRichText(card.statement)}
            </div>
            <div class="judge-grid">
              <button type="button" class="btn btn-danger-cta" data-bz-pick="true">
                ${icon('bolt', 16)} 有坑！
              </button>
              <button type="button" class="btn btn-ok-cta" data-bz-pick="false">
                ${icon('check', 16)} 没毛病
              </button>
            </div>
          </div>

          ${run.lastFeedback
            ? `<div class="feedback-banner ${run.lastFeedback.ok ? 'ok' : 'err'}">
                 <div style="font-weight:700;margin-bottom:4px;">${run.lastFeedback.ok ? '上一题排雷成功！' : '上一题踩坑啦，1 秒记住：'}</div>
                 <div>${renderRichText(run.lastFeedback.text)}</div>
                 ${renderJuniorPills(run.lastFeedback.juniorRefs)}
               </div>`
            : '<div class="section-hint" style="text-align:center;padding:8px;">快速判断上面的结论是否有坑，连击越高加分越快！</div>'}
        </div>
      </div>
    `;

    root.querySelector('#bz-close')?.addEventListener('click', () => closeModal(onFinish));

    root.querySelectorAll('[data-bz-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const guess = btn.dataset.bzPick === 'true';
        const ok = guess === card.isTrap;
        run.total += 1;
        if (ok) {
          run.correct += 1;
          run.combo += 1;
          run.maxCombo = Math.max(run.maxCombo, run.combo);
          run.score += 10 + Math.min(run.combo, 5) * 2;
          if (run.combo >= 2) sfx.combo(run.combo);
          else sfx.correct();
        } else {
          run.combo = 0;
          sfx.wrong();
        }
        run.lastFeedback = { ok, text: card.explain, juniorRefs: card.juniorRefs };
        run.idx += 1;
        render();
      });
    });
  };

  clearInterval(blitzTimer);
  blitzTimer = setInterval(() => {
    run.timeLeft -= 1;
    const timerEl = root.querySelector('#bz-timer');
    const barEl = root.querySelector('.challenge-bar-fill');
    if (timerEl) timerEl.innerHTML = `${icon('clock', 14)} ${Math.max(0, run.timeLeft)}s`;
    if (barEl) {
      barEl.style.width = `${Math.max(0, Math.round((run.timeLeft / 60) * 100))}%`;
      if (run.timeLeft <= 12) barEl.style.background = 'var(--err-text)';
    }
    if (run.timeLeft <= 0) {
      run.finished = true;
      render();
    }
  }, 1000);

  render();
}
