/**
 * Desmos 招牌玩法本土化：函数弹珠吃星（Marbleslides · v1.12.0）
 * 原生 Canvas 60fps 子步长物理引擎 + 6 个初高中核心函数关卡（零外部依赖、深浅双主题）
 */

import { escapeHtml, hydratePendingMath, renderTex } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { burstConfetti, sfx } from './sfx.js';

const XR = [-6, 6];
const YR = [-5, 5];
const BALL_R = 0.28;
const STAR_R = 0.56;
const GRAVITY = 12.0;

function fmtSigned(v, digits = 1) {
  const n = Number(v);
  const abs = Math.abs(n).toFixed(digits);
  if (Math.abs(n) < 0.01) return '';
  return n > 0 ? `+ ${abs}` : `- ${abs}`;
}

export const MARBLE_LEVELS = [
  {
    id: 'ms-linear',
    title: '一次函数滑道',
    tag: '初二 · 斜率与截距',
    hint: '把斜率 $k$ 调成负数让滑道向右下方倾斜，再调截距 $b$ 对准三颗星。',
    spawn: { x: -4.2, y: 4.1, vx: 0.4, vy: 0 },
    stars: [
      { x: -2.0, y: 1.7 },
      { x: 0.5, y: 0.2 },
      { x: 3.0, y: -1.3 }
    ],
    params: [
      { k: 'k', tex: 'k', min: -1.5, max: 1.5, step: 0.1, v: 0.3, fd: 1 },
      { k: 'b', tex: 'b', min: -3.0, max: 3.0, step: 0.2, v: 1.4, fd: 1 }
    ],
    solution: { k: -0.6, b: 0.2 },
    fn: (P, x) => P.k * x + P.b,
    formulaTex: (P) => `y = ${P.k.toFixed(1)}x ${fmtSigned(P.b, 1)}`
  },
  {
    id: 'ms-quad',
    title: '二次函数山谷',
    tag: '高一 · 顶点式平移',
    hint: '开口向上（$a > 0$）才能接住弹珠，左右调对称轴 $h$ 和最低点 $k$ 让球滑过谷底再爬坡吃星。',
    spawn: { x: -4.0, y: 4.2, vx: 0.2, vy: 0 },
    stars: [
      { x: -2.4, y: -0.1 },
      { x: 0.5, y: -1.9 },
      { x: 3.2, y: -0.3 }
    ],
    params: [
      { k: 'a', tex: 'a', min: -0.5, max: 0.6, step: 0.05, v: -0.2, fd: 2 },
      { k: 'h', tex: 'h', min: -3.0, max: 3.0, step: 0.5, v: -1.5, fd: 1 },
      { k: 'k', tex: 'k', min: -3.5, max: 2.5, step: 0.2, v: 1.2, fd: 1 }
    ],
    solution: { a: 0.22, h: 0.5, k: -2.2 },
    fn: (P, x) => P.a * (x - P.h) * (x - P.h) + P.k,
    formulaTex: (P) => `y = ${P.a.toFixed(2)}(x ${fmtSigned(-P.h, 1)})^2 ${fmtSigned(P.k, 1)}`
  },
  {
    id: 'ms-abs',
    title: '绝对值 V 字槽',
    tag: '初一/高一 · 折点对称',
    hint: '让 $a > 0$ 搭出舒缓的 V 字滑槽，把折点 $(h, k)$ 移到中下方引导弹珠吃掉两侧星星。',
    spawn: { x: -4.2, y: 4.2, vx: 1.6, vy: 0 },
    stars: [
      { x: -2.0, y: -1.0 },
      { x: 0.5, y: -2.0 },
      { x: 2.5, y: -1.3 }
    ],
    params: [
      { k: 'a', tex: 'a', min: -1.0, max: 1.2, step: 0.1, v: -0.5, fd: 1 },
      { k: 'h', tex: 'h', min: -3.0, max: 3.0, step: 0.5, v: -1.0, fd: 1 },
      { k: 'k', tex: 'k', min: -3.5, max: 2.0, step: 0.2, v: 1.4, fd: 1 }
    ],
    solution: { a: 0.4, h: 0.5, k: -2.4 },
    fn: (P, x) => P.a * Math.abs(x - P.h) + P.k,
    formulaTex: (P) => `y = ${P.a.toFixed(1)}|x ${fmtSigned(-P.h, 1)}| ${fmtSigned(P.k, 1)}`
  },
  {
    id: 'ms-exp',
    title: '指数极速滑梯',
    tag: '高一 · 指数函数平移',
    hint: '指数函数单调递增，让弹珠从右侧滑入，调底数 $a$、平移 $h$ 与渐近线 $k$ 顺势滑向左下。',
    spawn: { x: 3.6, y: 4.2, vx: -0.3, vy: 0 },
    stars: [
      { x: 2.6, y: -0.1 },
      { x: 0.5, y: -1.5 },
      { x: -2.5, y: -2.2 }
    ],
    params: [
      { k: 'a', tex: 'a', min: 1.2, max: 2.4, step: 0.1, v: 1.3, fd: 1 },
      { k: 'h', tex: 'h', min: -2.0, max: 2.5, step: 0.5, v: -1.0, fd: 1 },
      { k: 'k', tex: 'k', min: -3.5, max: 2.0, step: 0.2, v: 1.0, fd: 1 }
    ],
    solution: { a: 1.6, h: 1.0, k: -2.6 },
    fn: (P, x) => Math.pow(P.a, x - P.h) + P.k,
    formulaTex: (P) => `y = ${P.a.toFixed(1)}^{x ${fmtSigned(-P.h, 1)}} ${fmtSigned(P.k, 1)}`
  },
  {
    id: 'ms-sin',
    title: '正弦波浪过山车',
    tag: '高一 · 振幅与相位',
    hint: '调整相位 $\\varphi$ 让起始波峰刚好托住弹珠向右俯冲过谷底，再翻越波峰吃掉右侧星星。',
    spawn: { x: -4.0, y: 4.0, vx: 1.2, vy: 0 },
    stars: [
      { x: -1.6, y: -1.2 },
      { x: 2.0, y: 0.9 },
      { x: 4.4, y: -0.2 }
    ],
    params: [
      { k: 'A', tex: 'A', min: 0.5, max: 2.4, step: 0.1, v: 0.8, fd: 1 },
      { k: 'phi', tex: '\\varphi', min: -3.0, max: 3.0, step: 0.2, v: 0.8, fd: 1 },
      { k: 'k', tex: 'k', min: -2.5, max: 2.5, step: 0.2, v: 1.4, fd: 1 }
    ],
    solution: { A: 1.4, phi: -0.8, k: -0.6 },
    fn: (P, x) => P.A * Math.sin(0.9 * x + P.phi) + P.k,
    formulaTex: (P) => `y = ${P.A.toFixed(1)}\\sin(0.9x ${fmtSigned(P.phi, 1)}) ${fmtSigned(P.k, 1)}`
  },
  {
    id: 'ms-inv',
    title: '反比例函数弯道',
    tag: '初三/高一 · 双曲线平移',
    hint: '调分子 $k > 0$ 与水平渐近线 $c$，利用右支平滑弯道把弹珠一路送向右侧三颗星。',
    spawn: { x: -2.6, y: 4.1, vx: 0.3, vy: 0 },
    stars: [
      { x: -1.8, y: 0.5 },
      { x: 0.2, y: -1.0 },
      { x: 3.0, y: -1.6 }
    ],
    params: [
      { k: 'k', tex: 'k', min: -4.0, max: 8.0, step: 0.5, v: -2.0, fd: 1 },
      { k: 'c', tex: 'c', min: -3.5, max: 2.5, step: 0.2, v: 1.5, fd: 1 }
    ],
    solution: { k: 5.0, c: -2.4 },
    fn: (P, x) => (x <= -3.7 ? NaN : P.k / (x + 4.0) + P.c),
    formulaTex: (P) => `y = \\frac{${P.k.toFixed(1)}}{x + 4} ${fmtSigned(P.c, 1)}`
  }
];

/**
 * 纯物理单步推进（供 Canvas 渲染与 Node 自动化物理校验共用）
 */
export function stepMarblePhysics(ball, level, params, dt) {
  const SUB = 8;
  const h = dt / SUB;
  const eps = 0.02;

  for (let s = 0; s < SUB; s++) {
    ball.vy -= GRAVITY * h;
    ball.x += ball.vx * h;
    ball.y += ball.vy * h;

    const yc = level.fn(params, ball.x);
    if (Number.isFinite(yc)) {
      const yL = level.fn(params, ball.x - eps);
      const yR = level.fn(params, ball.x + eps);
      if (Number.isFinite(yL) && Number.isFinite(yR)) {
        const m = Math.max(-6, Math.min(6, (yR - yL) / (2 * eps)));
        const invLen = 1 / Math.hypot(1, m);
        const nx = -m * invLen;
        const ny = invLen;
        const dist = (ball.y - yc) * ny;

        if (dist < BALL_R && dist > -0.45) {
          const push = BALL_R - dist;
          ball.x += nx * push;
          ball.y += ny * push;
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) {
            const restitution = 0.16;
            ball.vx -= (1 + restitution) * vn * nx;
            ball.vy -= (1 + restitution) * vn * ny;
            // 极轻切向阻尼保持顺滑滚动
            ball.vx *= 0.9992;
            ball.vy *= 0.9992;
          }
        }
      }
    }
  }
}

export function simulateMarbleLevel(level, params, maxSeconds = 4.5) {
  const ball = { ...level.spawn };
  const hit = level.stars.map(() => false);
  const steps = Math.round(maxSeconds * 60);
  const dt = 1 / 60;
  for (let i = 0; i < steps; i++) {
    stepMarblePhysics(ball, level, params, dt);
    level.stars.forEach((st, idx) => {
      if (!hit[idx] && Math.hypot(ball.x - st.x, ball.y - st.y) <= STAR_R) {
        hit[idx] = true;
      }
    });
    if (hit.every(Boolean)) return { cleared: true, hitCount: hit.length, sec: Number((i / 60).toFixed(2)) };
    if (ball.x < XR[0] - 2 || ball.x > XR[1] + 2 || ball.y < YR[0] - 3) break;
  }
  return { cleared: hit.every(Boolean), hitCount: hit.filter(Boolean).length, sec: maxSeconds };
}

export function openMarbleslidesModal({ levelId = null, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  const clearedMap = store.getState().marblesCleared || {};
  let levelIdx = levelId
    ? Math.max(0, MARBLE_LEVELS.findIndex((l) => l.id === levelId))
    : Math.max(0, MARBLE_LEVELS.findIndex((l) => !clearedMap[l.id]));
  if (levelIdx < 0) levelIdx = 0;

  let rafId = null;
  let running = false;
  let params = {};
  let ball = null;
  let hitStars = [];
  let particles = [];
  let trail = [];
  let elapsed = 0;
  let wonNow = false;
  let attempts = 0;

  const initLevelState = () => {
    cancelAnimationFrame(rafId);
    rafId = null;
    running = false;
    wonNow = false;
    attempts = 0;
    const lv = MARBLE_LEVELS[levelIdx];
    params = {};
    lv.params.forEach((p) => { params[p.k] = p.v; });
    ball = { ...lv.spawn };
    hitStars = lv.stars.map(() => false);
    particles = [];
    trail = [];
    elapsed = 0;
  };

  initLevelState();
  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    cancelAnimationFrame(rafId);
    rafId = null;
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  const render = () => {
    const lv = MARBLE_LEVELS[levelIdx];
    const cleared = store.getState().marblesCleared || {};
    const doneCount = MARBLE_LEVELS.filter((l) => cleared[l.id]).length;

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="ms-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;line-height:1.2;">函数弹珠吃星</div>
            <div class="section-hint num">已通关 ${doneCount} / ${MARBLE_LEVELS.length} 关 · 调函数造滑道</div>
          </div>
          <span class="badge ${cleared[lv.id] ? 'badge-ok' : 'badge-primary'}">${cleared[lv.id] ? '已通关' : `第 ${levelIdx + 1} 关`}</span>
        </div>

        <div class="segment-bar" style="margin-bottom:10px;">
          ${MARBLE_LEVELS.map((item, i) => `
            <button type="button" class="chapter-chip ${i === levelIdx ? 'active' : ''}" data-ms-lv="${i}">
              ${cleared[item.id] ? '✓ ' : ''}${i + 1}. ${escapeHtml(item.title)}
            </button>`).join('')}
        </div>

        <div class="challenge-stage">
          <div class="card card-compact">
            <div class="section-head" style="margin-bottom:6px;">
              <span class="badge badge-primary">${escapeHtml(lv.tag)}</span>
              <span class="badge badge-muted num" id="ms-star-counter">吃星 0 / 3</span>
            </div>
            <div class="ms-formula-bar" id="ms-formula-bar">${renderTex(lv.formulaTex(params), false)}</div>
            <div class="ms-canvas-wrap">
              <canvas id="ms-canvas" class="ms-canvas"></canvas>
            </div>
            <div id="ms-sliders" class="mt-8"></div>

            <div class="btn-row mt-12">
              <button type="button" class="btn btn-cta" id="ms-launch" style="flex:2;">
                ${icon('play', 16)} 发射弹珠
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="ms-reset" style="flex:0 0 auto;min-width:74px;">
                ${icon('undo', 15)} 重置
              </button>
            </div>

            <div class="info-box mt-8" style="font-size:12.5px;padding:9px 11px;">
              <strong>小提示：</strong><span id="ms-hint-box"></span>
              <div id="ms-solution-wrap" class="hidden mt-8">
                <button type="button" class="btn btn-soft btn-sm" id="ms-apply-sol">${icon('sparkles', 14)} 卡住了？一键填入参考参数看曲线</button>
              </div>
            </div>

            <div id="ms-win-banner" class="feedback-banner ok hidden mt-8">
              <div style="font-weight:700;margin-bottom:4px;">三颗星全吃光！你已经把这条函数的平移规律摸透了！</div>
              <div class="btn-row mt-8">
                ${levelIdx < MARBLE_LEVELS.length - 1
                  ? '<button type="button" class="btn btn-ok-cta btn-sm" id="ms-next-lv">挑战下一关 →</button>'
                  : '<button type="button" class="btn btn-ok-cta btn-sm" id="ms-all-cleared">全部 6 关通关，返回</button>'}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // 渲染提示中的公式
    const hintBox = root.querySelector('#ms-hint-box');
    if (hintBox) {
      hintBox.innerHTML = lv.hint.replace(/\$([^$]+)\$/g, (_, tex) => renderTex(tex, false));
    }

    const canvas = root.querySelector('#ms-canvas');
    const ctx2d = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(280, canvas.clientWidth || 330);
    const cssH = 240;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx2d.scale(dpr, dpr);

    const toPxX = (x) => ((x - XR[0]) / (XR[1] - XR[0])) * cssW;
    const toPxY = (y) => ((YR[1] - y) / (YR[1] - YR[0])) * cssH;

    const getThemeColors = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      return {
        bg: dark ? '#0F172A' : '#FAFCFF',
        grid: dark ? '#1E2D47' : '#E6ECF5',
        axis: dark ? '#64748B' : '#94A3B8',
        curve: dark ? '#60A5FA' : '#2563EB',
        ball: dark ? '#F43F5E' : '#E11D48',
        star: '#F59E0B',
        starHit: '#10B981'
      };
    };

    const drawStar = (cx, cy, r, fill, alpha = 1) => {
      ctx2d.save();
      ctx2d.globalAlpha = alpha;
      ctx2d.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (Math.PI / 5) * i - Math.PI / 2;
        const rad = i % 2 === 0 ? r : r * 0.46;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.closePath();
      ctx2d.fillStyle = fill;
      ctx2d.fill();
      ctx2d.restore();
    };

    const drawFrame = () => {
      const C = getThemeColors();
      ctx2d.fillStyle = C.bg;
      ctx2d.fillRect(0, 0, cssW, cssH);

      // 网格
      ctx2d.strokeStyle = C.grid;
      ctx2d.lineWidth = 1;
      for (let gx = Math.ceil(XR[0]); gx <= XR[1]; gx++) {
        const px = toPxX(gx);
        ctx2d.beginPath(); ctx2d.moveTo(px, 0); ctx2d.lineTo(px, cssH); ctx2d.stroke();
      }
      for (let gy = Math.ceil(YR[0]); gy <= YR[1]; gy++) {
        const py = toPxY(gy);
        ctx2d.beginPath(); ctx2d.moveTo(0, py); ctx2d.lineTo(cssW, py); ctx2d.stroke();
      }

      // 坐标轴与刻度数字（一眼对齐截距与顶点）
      const ox = toPxX(0);
      const oy = toPxY(0);
      ctx2d.strokeStyle = C.axis;
      ctx2d.lineWidth = 1.4;
      ctx2d.beginPath(); ctx2d.moveTo(0, oy); ctx2d.lineTo(cssW, oy); ctx2d.stroke();
      ctx2d.beginPath(); ctx2d.moveTo(ox, 0); ctx2d.lineTo(ox, cssH); ctx2d.stroke();

      ctx2d.fillStyle = C.axis;
      ctx2d.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'top';
      for (const tx of [-4, -2, 2, 4]) {
        ctx2d.fillText(String(tx), toPxX(tx), oy + 4);
      }
      ctx2d.textAlign = 'right';
      ctx2d.textBaseline = 'middle';
      for (const ty of [-4, -2, 2, 4]) {
        ctx2d.fillText(String(ty), ox - 5, toPxY(ty));
      }
      ctx2d.fillText('0', ox - 4, oy + 9);

      // 函数曲线
      ctx2d.strokeStyle = C.curve;
      ctx2d.lineWidth = 3;
      ctx2d.lineCap = 'round';
      ctx2d.beginPath();
      let pen = false;
      let prevY = null;
      const N = 260;
      for (let i = 0; i <= N; i++) {
        const x = XR[0] + ((XR[1] - XR[0]) * i) / N;
        const y = lv.fn(params, x);
        const ok = Number.isFinite(y) && y >= YR[0] - 4 && y <= YR[1] + 4;
        const jump = prevY !== null && Math.abs(y - prevY) > 6;
        if (ok && !jump) {
          const px = toPxX(x);
          const py = toPxY(y);
          if (!pen) ctx2d.moveTo(px, py);
          else ctx2d.lineTo(px, py);
          pen = true;
        } else {
          pen = false;
        }
        prevY = ok ? y : null;
      }
      ctx2d.stroke();

      // 弹珠尾迹
      if (trail.length > 1) {
        ctx2d.strokeStyle = 'rgba(225, 29, 72, 0.35)';
        ctx2d.lineWidth = 2.5;
        ctx2d.beginPath();
        trail.forEach((pt, i) => {
          const px = toPxX(pt.x);
          const py = toPxY(pt.y);
          if (i === 0) ctx2d.moveTo(px, py);
          else ctx2d.lineTo(px, py);
        });
        ctx2d.stroke();
      }

      // 星星
      lv.stars.forEach((st, idx) => {
        const px = toPxX(st.x);
        const py = toPxY(st.y);
        if (hitStars[idx]) {
          drawStar(px, py, 9, C.starHit, 0.32);
        } else {
          drawStar(px, py, 11, C.star, 1);
        }
      });

      // 粒子
      particles.forEach((p) => {
        ctx2d.fillStyle = p.color;
        ctx2d.globalAlpha = Math.max(0, p.life);
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.globalAlpha = 1;
      });

      // 弹珠起点光圈 + 弹珠本体
      const sx = toPxX(lv.spawn.x);
      const sy = toPxY(lv.spawn.y);
      ctx2d.strokeStyle = 'rgba(225, 29, 72, 0.35)';
      ctx2d.lineWidth = 1.5;
      ctx2d.beginPath();
      ctx2d.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx2d.stroke();

      const bx = toPxX(ball.x);
      const by = toPxY(ball.y);
      ctx2d.fillStyle = C.ball;
      ctx2d.beginPath();
      ctx2d.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.fillStyle = 'rgba(255,255,255,0.65)';
      ctx2d.beginPath();
      ctx2d.arc(bx - 2.3, by - 2.3, 2.2, 0, Math.PI * 2);
      ctx2d.fill();
    };

    const updateStarCounter = () => {
      const cnt = hitStars.filter(Boolean).length;
      const el = root.querySelector('#ms-star-counter');
      if (el) {
        el.textContent = `吃星 ${cnt} / ${lv.stars.length}`;
        el.className = `badge ${cnt === lv.stars.length ? 'badge-ok' : 'badge-muted'} num`;
      }
    };

    const resetBall = () => {
      cancelAnimationFrame(rafId);
      rafId = null;
      running = false;
      ball = { ...lv.spawn };
      hitStars = lv.stars.map(() => false);
      particles = [];
      trail = [];
      elapsed = 0;
      updateStarCounter();
      const btn = root.querySelector('#ms-launch');
      if (btn) btn.innerHTML = `${icon('play', 16)} 发射弹珠`;
      drawFrame();
    };

    const tick = () => {
      if (!running) return;
      stepMarblePhysics(ball, lv, params, 1 / 60);
      elapsed += 1 / 60;
      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > 45) trail.shift();

      lv.stars.forEach((st, idx) => {
        if (!hitStars[idx] && Math.hypot(ball.x - st.x, ball.y - st.y) <= STAR_R) {
          hitStars[idx] = true;
          const cnt = hitStars.filter(Boolean).length;
          sfx.combo(cnt);
          const px = toPxX(st.x);
          const py = toPxY(st.y);
          for (let k = 0; k < 10; k++) {
            const ang = (Math.PI * 2 * k) / 10;
            particles.push({ x: px, y: py, vx: Math.cos(ang) * 2.2, vy: Math.sin(ang) * 2.2, life: 1, color: '#F59E0B' });
          }
          updateStarCounter();
        }
      });

      particles.forEach((p) => { p.x += p.vx; p.y += p.vy; p.life -= 0.04; });
      particles = particles.filter((p) => p.life > 0);
      drawFrame();

      if (hitStars.every(Boolean) && !wonNow) {
        wonNow = true;
        running = false;
        store.markMarbleCleared(lv.id);
        sfx.victory();
        burstConfetti();
        const banner = root.querySelector('#ms-win-banner');
        if (banner) banner.classList.remove('hidden');
        const btn = root.querySelector('#ms-launch');
        if (btn) btn.innerHTML = `${icon('play', 16)} 再发射一次`;
        return;
      }

      if (elapsed > 5.0 || ball.x < XR[0] - 2 || ball.x > XR[1] + 2 || ball.y < YR[0] - 3) {
        running = false;
        attempts += 1;
        const btn = root.querySelector('#ms-launch');
        if (btn) btn.innerHTML = `${icon('play', 16)} 调完再发射`;
        if (attempts >= 2 && !wonNow) {
          root.querySelector('#ms-solution-wrap')?.classList.remove('hidden');
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    // 挂载滑杆
    const slidersBox = root.querySelector('#ms-sliders');
    const formulaBar = root.querySelector('#ms-formula-bar');
    lv.params.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'plot-slider-row';
      const lab = document.createElement('span');
      lab.className = 'plot-slider-label';
      lab.innerHTML = renderTex(p.tex, false);
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.className = 'plot-range';
      inp.min = String(p.min);
      inp.max = String(p.max);
      inp.step = String(p.step);
      inp.value = String(params[p.k]);
      const val = document.createElement('b');
      val.className = 'plot-slider-val';
      val.textContent = Number(params[p.k]).toFixed(p.fd);

      inp.addEventListener('input', () => {
        params[p.k] = Number(inp.value);
        val.textContent = params[p.k].toFixed(p.fd);
        formulaBar.innerHTML = renderTex(lv.formulaTex(params), false);
        if (running) resetBall();
        else drawFrame();
      });
      row.append(lab, inp, val);
      slidersBox.appendChild(row);
    });

    drawFrame();
    hydratePendingMath(root);

    root.querySelector('#ms-apply-sol')?.addEventListener('click', () => {
      sfx.tap();
      Object.assign(params, lv.solution);
      root.querySelectorAll('#ms-sliders input[type="range"]').forEach((inp, idx) => {
        const p = lv.params[idx];
        if (!p) return;
        inp.value = String(params[p.k]);
        const valEl = inp.parentElement?.querySelector('.plot-slider-val');
        if (valEl) valEl.textContent = Number(params[p.k]).toFixed(p.fd);
      });
      formulaBar.innerHTML = renderTex(lv.formulaTex(params), false);
      hydratePendingMath(formulaBar);
      resetBall();
    });

    root.querySelector('#ms-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#ms-reset')?.addEventListener('click', () => {
      sfx.tap();
      initLevelState();
      render();
    });
    root.querySelector('#ms-launch')?.addEventListener('click', () => {
      sfx.tap();
      resetBall();
      running = true;
      const btn = root.querySelector('#ms-launch');
      if (btn) btn.innerHTML = `${icon('flame', 16)} 弹珠滚动中…`;
      rafId = requestAnimationFrame(tick);
    });
    root.querySelectorAll('[data-ms-lv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        levelIdx = Number(btn.dataset.msLv);
        initLevelState();
        render();
      });
    });
    root.querySelector('#ms-next-lv')?.addEventListener('click', () => {
      sfx.tap();
      levelIdx = Math.min(MARBLE_LEVELS.length - 1, levelIdx + 1);
      initLevelState();
      render();
    });
    root.querySelector('#ms-all-cleared')?.addEventListener('click', () => {
      sfx.tap();
      close();
    });
  };

  render();
}
