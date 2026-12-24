/**
 * IXL SmartScore 动态熟练度冲分模式（v1.12.0）
 * 0→100 实时熟练度仪表盘：三档自适应出题（热身/爬坡/挑战）+ 答错强制「我的选择 vs 正确思路」对照卡 + 自动联动错题血条
 */

import { getChapterMeta, getHighschoolLessonById, getHighschoolLessons, loadAllGrades } from '../data-loader.js';
import { escapeHtml, hydratePendingMath, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { renderJuniorPills } from './junior-drawer.js';
import { burstConfetti, sfx } from './sfx.js';
import { VARIANT_TEMPLATES } from './variant-gen.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];

const SCOPES = [
  { id: 'g1', label: '高一必修' },
  { id: 'g2', label: '高二选修' },
  { id: 'real', label: '高考真题' },
  { id: 'all', label: '全库冲刺' }
];

/**
 * 纯函数：计算 IXL SmartScore 单题得分变化（供组件与单元测试共用）
 */
export function calcSmartScoreDelta(currentScore, isRight, streak = 0) {
  const s = Math.max(0, Math.min(100, Math.round(currentScore)));
  if (isRight) {
    let delta;
    if (s < 50) delta = streak >= 2 ? 15 : 14;
    else if (s < 80) delta = streak >= 3 ? 10 : 8;
    else delta = streak >= 3 ? 6 : 5;
    const next = Math.min(100, s + delta);
    return { next, delta: next - s };
  }
  const drop = s < 50 ? 3 : s < 80 ? 6 : 8;
  const next = Math.max(0, s - drop);
  return { next, delta: next - s };
}

function getZoneMeta(score) {
  if (score >= 90) return { label: '冲刺大师区（90–100）', badgeCls: 'badge-ok', numCls: 'zone-master', hint: '挑战难题与高考真题，稳住就是 100 分！' };
  if (score >= 80) return { label: '熟练过关区（80–89）', badgeCls: 'badge-junior', numCls: 'zone-challenge', hint: '已达到 80 分过关线！继续冲刺挑战区' };
  if (score >= 50) return { label: '爬坡巩固区（50–79）', badgeCls: 'badge-primary', numCls: '', hint: '中档题发力期，答错会掉 6 分，先算准再点' };
  return { label: '热身起步区（0–49）', badgeCls: 'badge-muted', numCls: '', hint: '基础题快速拉分，每答对 1 题 +14 分' };
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function openSmartScoreModal({ gradeId = null, ctx = null, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  const initialScope = ['g1', 'g2', 'real', 'all'].includes(gradeId)
    ? gradeId
    : (store.getState().activeGrade === 'g3' ? 'real' : (store.getState().activeGrade || 'g1'));

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  root.innerHTML = `
    <div class="challenge-shell">
      <div class="challenge-top">
        <button type="button" class="close-btn" id="ss-loading-close" aria-label="关闭">${icon('x', 18)}</button>
        <span style="font-size:15px;font-weight:700;">阶梯熟练度冲分</span>
        <span class="badge badge-muted">加载题库…</span>
      </div>
      <div class="card empty-state">正在装填分层题库与变式引擎…</div>
    </div>
  `;

  let closedEarly = false;
  const close = () => {
    closedEarly = true;
    saveIfNeeded();
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  let session = {
    scope: initialScope,
    score: 0,
    peakScore: 0,
    savedPeak: 0,
    streak: 0,
    rightCount: 0,
    totalCount: 0,
    lastDelta: 0,
    askedIds: new Set(),
    current: null,
    picked: null,
    submitted: false,
    passed80Celebrated: false,
    passed100Celebrated: false
  };

  const saveIfNeeded = () => {
    if (session.totalCount > 0 && session.peakScore > session.savedPeak) {
      store.recordSmartScore(session.scope, session.peakScore);
      session.savedPeak = session.peakScore;
    }
  };

  root.querySelector('#ss-loading-close')?.addEventListener('click', () => { sfx.tap(); close(); });

  const { allDrills, allGaokaoReal } = await loadAllGrades();
  if (closedEarly) return;

  const isSingleChoice = (q) => q && q.type === 1 && Array.isArray(q.opts) && q.opts.length >= 4 && typeof q.ans === 'number';
  const bankDrills = allDrills.filter(isSingleChoice);
  const bankReal = allGaokaoReal.filter(isSingleChoice);

  const buildVariantQuestion = (scope) => {
    const tpls = scope === 'g1' || scope === 'g2'
      ? VARIANT_TEMPLATES.filter((t) => t.grade === scope)
      : VARIANT_TEMPLATES;
    const pool = tpls.length ? tpls : VARIANT_TEMPLATES;
    const tpl = pool[Math.floor(Math.random() * pool.length)];
    const built = tpl.generate();
    return {
      id: `var-${tpl.key}-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      isVariant: true,
      grade: tpl.grade,
      chapterId: tpl.chapterId,
      topicLabel: `变式 · ${tpl.topic}`,
      tierLabel: '动态变式',
      q: built.q,
      opts: built.opts,
      ans: built.ans,
      exp: built.exp,
      tip: ''
    };
  };

  const pickNextQuestion = () => {
    const { scope, score, askedIds } = session;
    let easyPool = [];
    let midPool = [];
    let hardPool = [];

    if (scope === 'real') {
      easyPool = bankReal.filter((q) => q.tier === '稳拿送分');
      midPool = bankReal.filter((q) => q.tier === '中档保分');
      hardPool = bankReal.filter((q) => q.tier !== '稳拿送分');
    } else {
      const scopedDrills = scope === 'all' ? bankDrills : bankDrills.filter((q) => q.grade === scope);
      const scopedReal = scope === 'all' ? bankReal : bankReal.filter((q) => q.grade === scope);
      easyPool = scopedDrills.filter((q) => q.stars === 1);
      midPool = scopedDrills.filter((q) => q.stars === 2);
      hardPool = [...scopedDrills.filter((q) => q.stars === 3), ...scopedReal];
    }

    const order = score < 50
      ? [easyPool, midPool, hardPool]
      : score < 80
        ? [midPool, hardPool, easyPool]
        : [hardPool, midPool, easyPool];

    for (const pool of order) {
      const unseen = pool.filter((q) => !askedIds.has(q.id));
      if (unseen.length > 0) {
        const picked = shuffle(unseen)[0];
        askedIds.add(picked.id);
        const ch = getChapterMeta(picked.chapterId);
        return {
          ...picked,
          isVariant: false,
          topicLabel: picked.year
            ? `${picked.year} ${picked.paper || '新高考Ⅰ卷'} ${picked.number || ''} · ${picked.topic || ''}`
            : `${ch?.name || picked.book || '核心考点'}`,
          tierLabel: picked.tier || (picked.stars === 3 ? '★★★ 挑战' : picked.stars === 2 ? '★★ 中档' : '★ 基础')
        };
      }
    }

    return buildVariantQuestion(scope);
  };

  const resetScope = (newScope) => {
    saveIfNeeded();
    session = {
      scope: newScope,
      score: 0,
      peakScore: 0,
      savedPeak: 0,
      streak: 0,
      rightCount: 0,
      totalCount: 0,
      lastDelta: 0,
      askedIds: new Set(),
      current: null,
      picked: null,
      submitted: false,
      passed80Celebrated: false,
      passed100Celebrated: false
    };
    session.current = pickNextQuestion();
  };

  session.current = pickNextQuestion();

  const render = () => {
    const q = session.current;
    const zone = getZoneMeta(session.score);
    const bestSaved = Math.max(
      session.peakScore,
      store.getState().smartScoreBest?.[session.scope]?.score || 0
    );
    const isWrong = session.submitted && session.picked !== q.ans;
    const isRight = session.submitted && session.picked === q.ans;
    const matchedLesson = isWrong
      ? ((q.lessonRef && getHighschoolLessonById(q.lessonRef)) ||
         getHighschoolLessons().find((l) => l.chapterId === q.chapterId) ||
         null)
      : null;
    const wrongDeltaLabel = session.lastDelta < 0 ? `${session.lastDelta} 分` : '0 分起底不扣分';

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="ss-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;line-height:1.2;">阶梯熟练度冲分</div>
            <div class="section-hint num">本区最高 ${bestSaved} 分 · 冲 80 过关</div>
          </div>
          <button type="button" class="top-pill-btn" id="ss-scratchpad" style="height:32px;padding:0 10px;">
            ${icon('pen', 13)} 草稿纸
          </button>
        </div>

        <div class="segment-bar" style="margin-bottom:10px;">
          ${SCOPES.map((sc) => `
            <button type="button" class="chapter-chip ${sc.id === session.scope ? 'active' : ''}" data-ss-scope="${sc.id}">
              ${sc.label}
            </button>`).join('')}
        </div>

        <!-- 实时动态熟练度仪表盘 -->
        <div class="ss-meter">
          <div>
            <div class="ss-score-num ${zone.numCls} num">${session.score}</div>
            <div style="font-size:11px;color:var(--text-muted);text-align:center;margin-top:2px;">当前熟练度</div>
          </div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span class="badge ${zone.badgeCls}">${zone.label}</span>
              <span class="section-hint num">已做 ${session.totalCount} 题 · 连对 ${session.streak}</span>
            </div>
            <div class="challenge-bar-wrap mt-8" style="height:8px;">
              <div class="challenge-bar-fill" style="width:${session.score}%;background:${session.score >= 80 ? 'var(--ok-text)' : 'var(--primary)'};"></div>
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:5px;">
              ${session.lastDelta !== 0
                ? `<strong style="color:${session.lastDelta > 0 ? 'var(--ok-text)' : 'var(--err-text)'};">${session.lastDelta > 0 ? `+${session.lastDelta}` : session.lastDelta} 分</strong> · `
                : ''}${zone.hint}
            </div>
          </div>
        </div>

        <div class="challenge-stage">
          <div class="card">
            <div class="section-head" style="margin-bottom:8px;">
              <span class="badge badge-primary">${escapeHtml(q.topicLabel)}</span>
              <span class="badge badge-muted">${escapeHtml(q.tierLabel)}</span>
            </div>

            <div style="font-size:15.5px;line-height:1.75;">${renderRichText(q.q)}</div>

            <div class="opt-list">
              ${q.opts.slice(0, 4).map((opt, i) => {
                let cls = '';
                if (session.submitted) {
                  if (i === q.ans) cls = 'correct';
                  else if (i === session.picked) cls = 'wrong';
                }
                return `
                  <button type="button" class="opt-btn ${cls}" data-ss-pick="${i}" ${session.submitted ? 'disabled' : ''}>
                    <span class="opt-key">${OPT_KEYS[i]}</span>
                    <span>${renderRichText(opt)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            ${isRight
              ? `<div class="feedback-banner ok reveal mt-12">
                   <div style="font-weight:700;margin-bottom:4px;">
                     ${session.score >= 100
                       ? '满分 100 达成！你是本区大师！'
                       : session.score >= 80 && session.score - session.lastDelta < 80
                         ? `突破 80 分过关线！（+${session.lastDelta} 分）`
                         : `答对了！熟练度 +${session.lastDelta} 分${session.streak >= 3 ? ` · ${session.streak} 连击` : ''}`}
                   </div>
                   <div>${renderRichText(q.exp || '')}</div>
                 </div>
                 <div class="btn-row mt-12">
                   <button type="button" class="btn btn-cta" id="ss-next">
                     ${session.score >= 100 ? '再刷一题保持手感 →' : '下一题继续冲分 →'}
                   </button>
                 </div>`
              : ''}

            ${isWrong
              ? `<div class="feedback-banner err reveal mt-12">
                   <div style="font-weight:700;">答偏了（${wrongDeltaLabel}）· 先对照错因再继续，同题已记入错题血条</div>
                 </div>
                 <div class="ss-compare-grid">
                   <div class="ss-compare-box mine">
                     <div style="font-size:11.5px;font-weight:700;margin-bottom:4px;">你的选择（${OPT_KEYS[session.picked]}）</div>
                     <div>${renderRichText(q.opts[session.picked] || '')}</div>
                   </div>
                   <div class="ss-compare-box right">
                     <div style="font-size:11.5px;font-weight:700;margin-bottom:4px;">正确答案（${OPT_KEYS[q.ans]}）</div>
                     <div>${renderRichText(q.opts[q.ans] || '')}</div>
                   </div>
                 </div>
                 <div class="detail-stack">
                   <div class="detail-item">
                     <div class="info-box-title">正确思路解析</div>
                     <div>${renderRichText(q.exp || '对照上方正确选项检查计算与定义域条件。')}</div>
                   </div>
                   ${q.tip
                     ? `<div class="detail-item pitfall">
                          <div class="info-box-title" style="color:var(--err-text);">考场避坑提醒</div>
                          <div>${renderRichText(q.tip)}</div>
                        </div>`
                     : ''}
                 </div>
                 ${renderJuniorPills(q.juniorRefs)}
                 ${matchedLesson
                   ? `<button type="button" class="real-lesson-cta" id="ss-open-lesson" data-ss-lesson="${escapeHtml(matchedLesson.id)}">
                        <span class="real-lesson-cta-main">
                          ${icon('sparkles', 16)}
                          <span>没看懂？2 分钟微课补这招：${renderRichText(matchedLesson.title)}</span>
                        </span>
                        ${icon('chevronRight', 16)}
                      </button>`
                   : ''}
                 <div class="btn-row mt-12">
                   <button type="button" class="btn btn-soft btn-sm" id="ss-ask-ai" style="flex:0 0 auto;">${icon('sparkles', 14)} 问 AI</button>
                   <button type="button" class="btn btn-primary" id="ss-next" style="flex:1;">
                     ${icon('checkCircle', 16)} 看懂错因了，继续冲分 →
                   </button>
                 </div>`
              : ''}
          </div>
        </div>
      </div>
    `;

    hydratePendingMath(root);

    if (session.submitted) {
      requestAnimationFrame(() => {
        root.querySelector('#ss-next')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }

    root.querySelector('#ss-open-lesson')?.addEventListener('click', () => {
      const targetId = matchedLesson?.id;
      if (!targetId) return;
      sfx.tap();
      close();
      if (ctx?.openHighschoolLesson) ctx.openHighschoolLesson(targetId);
    });

    root.querySelector('#ss-ask-ai')?.addEventListener('click', () => {
      sfx.tap();
      ctx?.openAiDrawer?.({
        topic: q.topicLabel,
        q: q.q,
        opts: q.opts,
        exp: q.exp
      });
    });

    root.querySelector('#ss-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#ss-scratchpad')?.addEventListener('click', () => {
      sfx.tap();
      import('./scratchpad.js').then((m) => m.openScratchpad());
    });

    root.querySelectorAll('[data-ss-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextScope = btn.dataset.ssScope;
        if (nextScope === session.scope) return;
        sfx.tap();
        resetScope(nextScope);
        render();
      });
    });

    root.querySelectorAll('[data-ss-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (session.submitted) return;
        const picked = Number(btn.dataset.ssPick);
        session.picked = picked;
        session.submitted = true;
        session.totalCount += 1;

        const right = picked === q.ans;
        if (right) {
          session.streak += 1;
          session.rightCount += 1;
          const res = calcSmartScoreDelta(session.score, true, session.streak);
          session.score = res.next;
          session.lastDelta = res.delta;
          session.peakScore = Math.max(session.peakScore, session.score);
          if (!q.isVariant) store.recordDrill(q.id, true, null);

          if (session.score >= 100 && !session.passed100Celebrated) {
            session.passed100Celebrated = true;
            saveIfNeeded();
            sfx.victory();
            burstConfetti();
          } else if (session.score >= 80 && !session.passed80Celebrated) {
            session.passed80Celebrated = true;
            saveIfNeeded();
            sfx.victory();
            burstConfetti();
          } else if (session.streak >= 2) {
            sfx.combo(Math.min(session.streak, 5));
          } else {
            sfx.correct();
          }
        } else {
          session.streak = 0;
          const res = calcSmartScoreDelta(session.score, false, 0);
          session.score = res.next;
          session.lastDelta = res.delta;
          if (!q.isVariant) store.recordDrill(q.id, false, 'no_idea');
          sfx.wrong();
        }
        render();
      });
    });

    root.querySelector('#ss-next')?.addEventListener('click', () => {
      sfx.tap();
      session.current = pickNextQuestion();
      session.picked = null;
      session.submitted = false;
      render();
    });
  };

  render();
}
