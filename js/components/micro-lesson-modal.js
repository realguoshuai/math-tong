/**
 * Mathigon 式逐步揭示微课弹窗（v1.5.0）
 * 统一调度初中（junior-labs.js）与高中（highschool-labs.js）双引擎
 * 核心原则：绝不一次甩整页公式墙——一次只给 1 步（①人话直觉 → ②手指互动摸规律 → ③10秒数字验证）
 */

import { getHighschoolLessonById, getHighschoolLessons, getJuniorLessonById, getJuniorLessons } from '../data-loader.js';
import { escapeHtml, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { mountG2Lab } from './g2-labs.js';
import { mountG3Lab } from './g3-labs.js';
import { mountHighschoolLab } from './highschool-labs.js';
import { icon } from './icons.js';
import { mountJuniorLab } from './junior-labs.js';
import { burstConfetti, sfx } from './sfx.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];

let modalRoot = null;

function getRoot() {
  if (!modalRoot) modalRoot = document.getElementById('challenge-modal-root');
  return modalRoot;
}

function closeLesson(onFinish) {
  const root = getRoot();
  if (root) {
    root.classList.add('hidden');
    root.innerHTML = '';
  }
  document.body.style.overflow = '';
  if (typeof onFinish === 'function') onFinish();
}

export function openMicroLesson({ scope = 'junior', lessonId = null, onFinish } = {}) {
  const root = getRoot();
  if (!root) return;

  const isHS = scope === 'highschool';
  const allScopeLessons = isHS ? getHighschoolLessons() : getJuniorLessons();
  if (!allScopeLessons.length) return;

  const state = store.getState();
  const clearedMap = isHS ? (state.highschoolLessonsCleared || {}) : (state.juniorLessonsCleared || {});
  const getter = isHS ? getHighschoolLessonById : getJuniorLessonById;

  const lesson =
    (lessonId && getter(lessonId)) ||
    allScopeLessons.find((l) => !clearedMap[l.id]) ||
    allScopeLessons[0];

  const lessons = isHS && lesson.grade
    ? allScopeLessons.filter((l) => l.grade === lesson.grade)
    : allScopeLessons;

  const lessonIdx = lessons.findIndex((l) => l.id === lesson.id);
  const nextLesson = lessonIdx >= 0 && lessonIdx < lessons.length - 1 ? lessons[lessonIdx + 1] : null;
  const gradePrefix = lesson.grade === 'g3' ? '高三' : lesson.grade === 'g2' ? '高二' : '高一';
  const scopeTitle = isHS ? `${lesson.book || gradePrefix}微课` : '初中数形微课';
  const doneHeadline = isHS ? `这个${gradePrefix}核心考点彻底拿下啦！` : '这块初中地基拿稳啦！';
  const fixesPrefix = isHS ? '直击新高考考点：' : '对应高中痛点：';

  const flow = {
    step: 1, // 1 -> 2 -> 3 -> 4(done)
    labGoalHit: false,
    quizPicked: null,
    quizRight: false,
    labMounted: false
  };

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const updateProgressBar = () => {
    const fill = root.querySelector('#ml-progress-fill');
    const stepText = root.querySelector('#ml-step-text');
    const pct = flow.step === 1 ? 25 : flow.step === 2 ? (flow.labGoalHit ? 68 : 52) : flow.step === 3 ? 85 : 100;
    if (fill) {
      fill.style.width = `${pct}%`;
      if (flow.step === 4) fill.style.background = 'var(--ok-text)';
    }
    if (stepText) {
      stepText.textContent = flow.step === 4 ? '本节已通关' : `第 ${Math.min(flow.step, 3)} / 3 步`;
    }
  };

  const scrollToEl = (el) => {
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  root.innerHTML = `
    <div class="challenge-shell">
      <div class="challenge-top">
        <button type="button" class="close-btn" id="ml-close" aria-label="关闭微课">${icon('x', 18)}</button>
        <div class="challenge-bar-wrap"><div class="challenge-bar-fill" id="ml-progress-fill" style="width:25%;"></div></div>
        <span class="badge badge-primary num" id="ml-step-text">第 1 / 3 步</span>
      </div>

      <div class="active-filter-bar" style="margin-bottom:10px;">
        <span>${escapeHtml(scopeTitle)} · 第 ${lesson.order} / ${lessons.length} 节</span>
        <span class="badge ${isHS ? 'badge-primary' : 'badge-junior'}">${escapeHtml(lesson.duration)}</span>
      </div>

      <div class="challenge-stage" id="ml-stage">
        <div class="ml-header-block">
          <h2 class="ml-lesson-title">${renderRichText(lesson.title)}</h2>
          <p class="ml-lesson-sub">${renderRichText(lesson.subtitle)}</p>
        </div>

        <!-- 第 1 步：人话直觉（默认仅展示这一步，零文字墙） -->
        <section class="card ml-step-card reveal" id="ml-step-1">
          <span class="badge badge-primary">${escapeHtml(lesson.step1_intuition.badge)}</span>
          <p class="ml-lead">${renderRichText(lesson.step1_intuition.lead)}</p>
          <p class="ml-analogy">${renderRichText(lesson.step1_intuition.analogy)}</p>
          <div class="ml-fixes-tag">
            ${icon('bolt', 13)} ${fixesPrefix}${renderRichText(lesson.fixesHighSchool)}
          </div>
          <button type="button" class="btn btn-cta mt-12" id="ml-unlock-2">
            ${icon('play', 16)} ${escapeHtml(lesson.step1_intuition.cta)}
          </button>
        </section>

        <!-- 第 2 步：离线 SVG 交互实验（解锁后展开） -->
        <section class="card ml-step-card hidden" id="ml-step-2">
          <span class="badge ${isHS ? 'badge-primary' : 'badge-junior'}">${escapeHtml(lesson.step2_lab.badge)}</span>
          <p class="ml-prompt">${renderRichText(lesson.step2_lab.prompt)}</p>
          <div class="plot-mission" id="ml-lab-mission">
            <span style="display:flex;align-items:center;gap:6px;">
              ${icon('target', 16)}
              <span>${renderRichText(lesson.step2_lab.goalText)}</span>
            </span>
            <span class="badge badge-primary" id="ml-lab-badge">动手试一试</span>
          </div>
          <div class="plot-card" id="ml-lab-mount"></div>
          <div class="feedback-banner ok hidden mt-12" id="ml-aha-box">
            <div style="font-weight:700;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
              ${icon('sparkles', 16)} 规律摸出来了！
            </div>
            <div>${renderRichText(lesson.step2_lab.aha)}</div>
          </div>
          <div class="mt-12" id="ml-step2-actions">
            <button type="button" class="btn btn-soft btn-block btn-sm" id="ml-skip-to-3">
              先看规律，进入 10 秒小验证 →
            </button>
          </div>
        </section>

        <!-- 第 3 步：10 秒数字验证（解锁后展开） -->
        <section class="card ml-step-card hidden" id="ml-step-3">
          <span class="badge badge-ok">${escapeHtml(lesson.step3_quiz.badge)}</span>
          <div class="ml-quiz-q">${renderRichText(lesson.step3_quiz.question)}</div>
          <div class="opt-list" id="ml-quiz-opts">
            ${lesson.step3_quiz.options
              .map(
                (opt, i) => `
              <button type="button" class="opt-btn" data-ml-opt="${i}">
                <span class="opt-key">${OPT_KEYS[i] || i + 1}</span>
                <span>${renderRichText(opt)}</span>
              </button>`
              )
              .join('')}
          </div>
          <div id="ml-quiz-feedback" class="hidden mt-12"></div>
        </section>

        <!-- 通关收束卡片 -->
        <section class="card ml-step-card hidden" id="ml-step-4" style="text-align:center;">
          <div style="width:56px;height:56px;border-radius:18px;margin:0 auto 12px;background:var(--ok-bg);color:var(--ok-text);display:flex;align-items:center;justify-content:center;">
            ${icon('trophy', 28)}
          </div>
          <h3 class="section-title" style="font-size:19px;">${doneHeadline}</h3>
          <div class="info-box mt-12" style="text-align:left;">
            <div class="info-box-title">考场一句话带走</div>
            <div>${renderRichText(lesson.step3_quiz.takeaway)}</div>
          </div>
          <div class="btn-row mt-12">
            ${nextLesson
              ? `<button type="button" class="btn btn-cta" id="ml-next-lesson">下一节：${renderRichText(nextLesson.title)} →</button>`
              : `<button type="button" class="btn btn-cta" id="ml-all-done">全部 ${lessons.length} 节已学完，返回</button>`}
            <button type="button" class="btn btn-outline btn-block" id="ml-finish-close">先休息一下，返回</button>
          </div>
        </section>
      </div>
    </div>
  `;

  const step2El = root.querySelector('#ml-step-2');
  const step3El = root.querySelector('#ml-step-3');
  const step4El = root.querySelector('#ml-step-4');

  const unlockStep3 = () => {
    if (flow.step >= 3) return;
    flow.step = 3;
    const skipBtn = root.querySelector('#ml-skip-to-3');
    if (skipBtn) skipBtn.classList.add('hidden');
    step3El.classList.remove('hidden');
    step3El.classList.add('reveal');
    updateProgressBar();
    scrollToEl(step3El);
  };

  const unlockStep2 = () => {
    if (flow.step >= 2) return;
    flow.step = 2;
    const btn = root.querySelector('#ml-unlock-2');
    if (btn) btn.classList.add('hidden');
    step2El.classList.remove('hidden');
    step2El.classList.add('reveal');
    updateProgressBar();

    if (!flow.labMounted) {
      flow.labMounted = true;
      const mountBox = root.querySelector('#ml-lab-mount');
      const onGoalHit = () => {
        if (flow.labGoalHit) return;
        flow.labGoalHit = true;
        sfx.ko();
        burstConfetti();

        const mission = root.querySelector('#ml-lab-mission');
        const badge = root.querySelector('#ml-lab-badge');
        const aha = root.querySelector('#ml-aha-box');
        const actions = root.querySelector('#ml-step2-actions');
        if (mission) mission.classList.add('cleared');
        if (badge) {
          badge.className = 'badge badge-ok';
          badge.textContent = '已摸出规律';
        }
        if (aha) {
          aha.classList.remove('hidden');
          aha.classList.add('reveal');
        }
        if (actions && flow.step < 3) {
          actions.innerHTML = `
            <button type="button" class="btn btn-cta" id="ml-go-3-now">
              ${icon('checkCircle', 17)} 太直观了！做一道 10 秒小验证
            </button>
          `;
          actions.querySelector('#ml-go-3-now')?.addEventListener('click', () => {
            sfx.tap();
            unlockStep3();
          });
        }
        updateProgressBar();
        scrollToEl(aha);
      };
      if (isHS) {
        if (!mountG3Lab(mountBox, lesson.labPreset, onGoalHit) && !mountG2Lab(mountBox, lesson.labPreset, onGoalHit)) {
          mountHighschoolLab(mountBox, lesson.labPreset, onGoalHit);
        }
      } else {
        mountJuniorLab(mountBox, lesson.labPreset, onGoalHit);
      }
    }
    scrollToEl(step2El);
  };

  root.querySelector('#ml-close')?.addEventListener('click', () => closeLesson(onFinish));

  root.querySelector('#ml-unlock-2')?.addEventListener('click', () => {
    sfx.tap();
    unlockStep2();
  });

  root.querySelector('#ml-skip-to-3')?.addEventListener('click', () => {
    sfx.tap();
    const aha = root.querySelector('#ml-aha-box');
    if (aha) aha.classList.remove('hidden');
    unlockStep3();
  });

  const optBtns = Array.from(root.querySelectorAll('[data-ml-opt]'));
  const fbBox = root.querySelector('#ml-quiz-feedback');
  optBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (flow.quizRight) return;
      const picked = Number(btn.dataset.mlOpt);
      const isRight = picked === lesson.step3_quiz.answer;
      flow.quizPicked = picked;

      optBtns.forEach((b) => b.classList.remove('wrong', 'correct'));
      if (isRight) {
        flow.quizRight = true;
        btn.classList.add('correct');
        optBtns.forEach((b) => { b.disabled = true; });
        if (isHS) store.markHighschoolLessonCleared(lesson.id);
        else store.markJuniorLessonCleared(lesson.id);
        sfx.victory();
        burstConfetti();

        fbBox.className = 'feedback-banner ok reveal mt-12';
        fbBox.innerHTML = `<div style="font-weight:700;margin-bottom:4px;">秒懂答对！</div><div>${renderRichText(lesson.step3_quiz.explain)}</div>`;

        flow.step = 4;
        step4El.classList.remove('hidden');
        step4El.classList.add('reveal');
        updateProgressBar();
        scrollToEl(step4El);
      } else {
        btn.classList.add('wrong');
        sfx.wrong();
        fbBox.className = 'feedback-banner err reveal mt-12';
        fbBox.innerHTML = `<div style="font-weight:700;margin-bottom:4px;">差一点点，再试一次！</div><div>提示：回头瞄一眼刚才图里的规律，再点正确选项。</div>`;
      }
    });
  });

  root.querySelector('#ml-next-lesson')?.addEventListener('click', () => {
    sfx.tap();
    openMicroLesson({ scope, lessonId: nextLesson.id, onFinish });
  });

  root.querySelector('#ml-all-done')?.addEventListener('click', () => closeLesson(onFinish));
  root.querySelector('#ml-finish-close')?.addEventListener('click', () => closeLesson(onFinish));
}

export function openJuniorLesson({ lessonId = null, onFinish } = {}) {
  openMicroLesson({ scope: 'junior', lessonId, onFinish });
}

export function openHighschoolLesson({ lessonId = null, onFinish } = {}) {
  openMicroLesson({ scope: 'highschool', lessonId, onFinish });
}
