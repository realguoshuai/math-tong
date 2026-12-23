/**
 * 高二选择性必修核心数形互动实验室引擎（v1.7.0：独立模块，4 个核心 SVG 实验）
 * 覆盖：直线与圆位置关系、等差等比数列赛跑、导数切线爬坡仪、正态分布钟形曲线
 */

import { renderTex } from '../math-render.js';
import { sfx } from './sfx.js';

const NS = 'http://www.w3.org/2000/svg';

function mk(tag, attrs = {}, text = null) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = String(text);
  return el;
}

function makeSlider(labelTex, min, max, step, val, digits, onChange) {
  const row = document.createElement('div');
  row.className = 'plot-slider-row';

  const lbl = document.createElement('span');
  lbl.className = 'plot-slider-label';
  lbl.innerHTML = renderTex(labelTex, false);

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'plot-range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(val);

  const out = document.createElement('b');
  out.className = 'plot-slider-val';
  const sync = () => {
    out.textContent = Number(input.value).toFixed(digits);
  };
  input.addEventListener('input', () => {
    sync();
    onChange(Number(input.value));
  });
  sync();

  row.append(lbl, input, out);
  return { row, input, setValue(v) { input.value = String(v); sync(); } };
}

/* ==================== 1. 直线与圆位置关系雷达 ==================== */
function mountLineCircle(box, onGoal) {
  const W = 340;
  const H = 216;
  const cx = 148;
  const cy = 116;
  const unit = 25;
  const R = 2.5;
  const state = { d: 1.0 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '直线与圆位置关系雷达图' });
  svg.appendChild(mk('line', { x1: 14, y1: cy, x2: W - 14, y2: cy, class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: cx, y1: 10, x2: cx, y2: H - 10, class: 'plot-axis' }));
  svg.appendChild(mk('circle', {
    cx, cy, r: R * unit,
    fill: 'color-mix(in srgb, var(--primary) 10%, transparent)',
    stroke: 'var(--primary)', 'stroke-width': 2.2
  }));
  svg.appendChild(mk('circle', { cx, cy, r: 4, fill: 'var(--primary)' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const d = state.d;
    const isTangent = Math.abs(d - R) <= 0.05;
    const isSecant = d < R - 0.05;

    // 沿 45° 方向法向量 u = (√2/2, √2/2) 放置垂足 H，直线方向为 (-√2/2, √2/2)
    const invS2 = Math.SQRT1_2;
    const hx = cx + d * invS2 * unit;
    const hy = cy - d * invS2 * unit;

    const lineSpan = 165;
    const lx1 = hx - lineSpan * invS2;
    const ly1 = hy - lineSpan * invS2;
    const lx2 = hx + lineSpan * invS2;
    const ly2 = hy + lineSpan * invS2;

    const statusCol = isTangent ? '#D97706' : isSecant ? 'var(--ok-text)' : 'var(--err-text)';
    dyn.appendChild(mk('line', { x1: lx1, y1: ly1, x2: lx2, y2: ly2, stroke: statusCol, 'stroke-width': 2.4, 'stroke-linecap': 'round' }));

    // 圆心到直线的垂线段 d
    dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: hx, y2: hy, stroke: 'var(--err-text)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }));
    dyn.appendChild(mk('circle', { cx: hx, cy: hy, r: isTangent ? 6.5 : 4, fill: isTangent ? '#D97706' : 'var(--err-text)' }));

    let chordLen = 0;
    let statusText;
    if (isSecant) {
      const half = Math.sqrt(R * R - d * d);
      chordLen = 2 * half;
      const ax = hx - half * invS2 * unit;
      const ay = hy - half * invS2 * unit;
      const bx = hx + half * invS2 * unit;
      const by = hy + half * invS2 * unit;
      // 勾股弦长半径辅助线 + 绿弦 AB
      dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: bx, y2: by, stroke: 'var(--primary)', 'stroke-width': 1.4, 'stroke-dasharray': '3 3' }));
      dyn.appendChild(mk('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: 'var(--ok-text)', 'stroke-width': 4, 'stroke-linecap': 'round' }));
      dyn.appendChild(mk('circle', { cx: ax, cy: ay, r: 5, fill: 'var(--ok-text)', stroke: '#FFFFFF', 'stroke-width': 1.5 }));
      dyn.appendChild(mk('circle', { cx: bx, cy: by, r: 5, fill: 'var(--ok-text)', stroke: '#FFFFFF', 'stroke-width': 1.5 }));
      statusText = '相交 (d < r) · 2 个交点';
    } else if (isTangent) {
      statusText = '相切 (d = r) · 恰好 1 个切点！';
    } else {
      statusText = '相离 (d > r) · 0 个交点';
    }

    dyn.appendChild(mk('text', { x: W - 14, y: 24, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: statusCol }, statusText));
    dyn.appendChild(mk('text', { x: 14, y: 24, 'font-size': 11.5, 'font-weight': 700, fill: 'var(--primary)' }, `半径 r = ${R.toFixed(1)}`));

    readout.innerHTML = isSecant
      ? `${renderTex(`d = ${d.toFixed(2)} < r = 2.50`, false)} · 弦长 ${renderTex(`|AB| = 2\\sqrt{r^2-d^2} = ${chordLen.toFixed(2)}`, false)}`
      : isTangent
        ? `${renderTex('d = r = 2.50', false)} · <strong style="color:#B45309;">刚好相切（唯一切点）</strong>`
        : `${renderTex(`d = ${d.toFixed(2)} > r = 2.50`, false)} · <strong style="color:var(--err-text);">圆与直线分离无交点</strong>`;

    if (user && isTangent && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('d', 0, 3.75, 0.25, state.d, 2, (v) => { state.d = v; draw(true); }).row
  );
}

/* ==================== 2. 等差等比数列阶梯赛跑 ==================== */
function mountSeqRace(box, onGoal) {
  const W = 340;
  const H = 206;
  const state = { n: 3, q: 1.4 };
  const diff = 2; // 等差数列 a_k = 1 + 2(k-1)
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '等差与等比数列增长对比图' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const { n, q } = state;

    const ap = [];
    const gp = [];
    for (let k = 1; k <= n; k++) {
      ap.push(1 + diff * (k - 1));
      gp.push(Math.pow(q, k - 1));
    }
    const maxV = Math.max(12, ...ap, ...gp);
    const baseY = 176;
    const maxH = 132;
    const slotW = (W - 36) / 6;

    // 图例
    grp.appendChild(mk('rect', { x: 16, y: 12, width: 10, height: 10, rx: 3, fill: 'var(--primary)' }));
    grp.appendChild(mk('text', { x: 30, y: 21, 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' }, '等差 (+2 匀速爬梯)'));
    grp.appendChild(mk('rect', { x: 164, y: 12, width: 10, height: 10, rx: 3, fill: '#D97706' }));
    grp.appendChild(mk('text', { x: 178, y: 21, 'font-size': 11, 'font-weight': 700, fill: '#B45309' }, `等比 (×${q.toFixed(1)} 火箭起飞)`));

    grp.appendChild(mk('line', { x1: 16, y1: baseY, x2: W - 16, y2: baseY, class: 'plot-axis' }));

    for (let k = 1; k <= 6; k++) {
      const gx = 20 + (k - 1) * slotW;
      grp.appendChild(mk('text', { x: gx + 20, y: baseY + 16, 'text-anchor': 'middle', 'font-size': 11, fill: k <= n ? 'var(--text)' : 'var(--text-muted)' }, `n=${k}`));
      if (k > n) continue;

      const vA = ap[k - 1];
      const vG = gp[k - 1];
      const hA = Math.max(4, (vA / maxV) * maxH);
      const hG = Math.max(4, (vG / maxV) * maxH);

      grp.appendChild(mk('rect', { x: gx + 2, y: baseY - hA, width: 16, height: hA, rx: 4, fill: 'var(--primary)', opacity: 0.88 }));
      grp.appendChild(mk('rect', { x: gx + 21, y: baseY - hG, width: 16, height: hG, rx: 4, fill: '#D97706', opacity: 0.9 }));

      if (k === n) {
        grp.appendChild(mk('text', { x: gx + 10, y: baseY - hA - 5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: 'var(--primary)' }, vA.toFixed(0)));
        grp.appendChild(mk('text', { x: gx + 29, y: baseY - hG - 5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#B45309' }, vG.toFixed(1)));
      }
    }

    const sumA = ap.reduce((s, v) => s + v, 0);
    const sumG = gp.reduce((s, v) => s + v, 0);
    readout.innerHTML = `第 ${n} 项：等差 ${renderTex(`a_${n}=${ap[n - 1]}`, false)}（${renderTex(`S_${n}=${sumA}`, false)}） · 等比 ${renderTex(`b_${n}=${gp[n - 1].toFixed(1)}`, false)}（${renderTex(`S_${n}=${sumG.toFixed(1)}`, false)}）`;

    if (user && n === 6 && q >= 1.8 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('n', 1, 6, 1, state.n, 0, (v) => { state.n = v; draw(true); }).row,
    makeSlider('q', 1.2, 2.2, 0.2, state.q, 1, (v) => { state.q = v; draw(true); }).row
  );
}

/* ==================== 3. 导数切线爬坡仪 ==================== */
function mountDerivTangent(box, onGoal) {
  const W = 340;
  const H = 212;
  const state = { x0: -1.8 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '导数切线斜率爬坡仪' });
  const X = (x) => ((x + 2.6) / 5.2) * (W - 28) + 14;
  const Y = (y) => ((2.4 - y) / 4.8) * (H - 22) + 11;

  for (let gx = -2; gx <= 2; gx++) svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  for (let gy = -2; gy <= 2; gy++) svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));

  const f = (x) => (x * x * x) / 3 - x;
  const df = (x) => x * x - 1;

  // 静态三次函数曲线
  let d = '';
  let pen = false;
  for (let i = 0; i <= 180; i++) {
    const x = -2.5 + (5.0 * i) / 180;
    const y = f(x);
    if (y >= -2.5 && y <= 2.5) {
      d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
      pen = true;
    } else pen = false;
  }
  svg.appendChild(mk('path', { d, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const x0 = state.x0;
    const y0 = f(x0);
    const k = df(x0);
    const isFlat = Math.abs(k) <= 0.08;
    const col = isFlat ? '#D97706' : k > 0 ? 'var(--ok-text)' : 'var(--err-text)';

    // 画局部切线段（水平跨度 Δx = ±0.75）
    const span = 0.75;
    const tx1 = x0 - span;
    const ty1 = y0 - k * span;
    const tx2 = x0 + span;
    const ty2 = y0 + k * span;

    dyn.appendChild(mk('line', { x1: X(tx1), y1: Y(ty1), x2: X(tx2), y2: Y(ty2), stroke: col, 'stroke-width': 3.2, 'stroke-linecap': 'round' }));
    dyn.appendChild(mk('circle', { cx: X(x0), cy: Y(y0), r: 6.5, fill: col, stroke: '#FFFFFF', 'stroke-width': 2 }));

    const mood = isFlat ? '切线放平！驻点 / 极值点 (f\'=0)' : k > 0 ? '上坡递增 (f\' > 0)' : '下坡递减 (f\' < 0)';
    dyn.appendChild(mk('text', { x: W - 14, y: 24, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: col }, mood));

    readout.innerHTML = `${renderTex(`x_0 = ${x0.toFixed(1)},\\quad f'(x_0) = ${k.toFixed(2)}`, false)} · <strong style="color:${col};">${isFlat ? '极值点！' : k > 0 ? '递增' : '递减'}</strong>`;

    if (user && isFlat && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('x_0', -2.0, 2.0, 0.2, state.x0, 1, (v) => { state.x0 = v; draw(true); }).row
  );
}

/* ==================== 4. 正态分布钟形曲线与 3σ 区间 ==================== */
function mountNormalBell(box, onGoal) {
  const W = 340;
  const H = 204;
  const state = { mu: 0, sigma: 1.0, band: 1 };
  let reached = false;

  const bandBar = document.createElement('div');
  bandBar.className = 'seg-pills';
  bandBar.style.marginBottom = '10px';
  bandBar.innerHTML = `
    <button type="button" class="seg-pill active" data-nb-band="1">1σ (68.3%)</button>
    <button type="button" class="seg-pill" data-nb-band="2">2σ (95.4%)</button>
    <button type="button" class="seg-pill" data-nb-band="3">3σ (99.7%)</button>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '正态分布钟形曲线与 3σ 面积图' });
  const X = (x) => ((x + 5) / 10) * (W - 24) + 12;
  const Y = (y) => 174 - (y / 0.86) * 144;

  svg.appendChild(mk('line', { x1: 12, y1: 174, x2: W - 12, y2: 174, class: 'plot-axis' }));
  for (let gx = -4; gx <= 4; gx += 2) {
    svg.appendChild(mk('text', { x: X(gx), y: 192, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--text-muted)' }, gx));
  }

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const pdf = (x, mu, sig) => Math.exp(-0.5 * Math.pow((x - mu) / sig, 2)) / (sig * Math.sqrt(2 * Math.PI));
  const PROBS = { 1: '68.3%', 2: '95.4%', 3: '99.7%' };

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const { mu, sigma, band } = state;
    const xL = Math.max(-5, mu - band * sigma);
    const xR = Math.min(5, mu + band * sigma);

    // 阴影概率面积路径
    let areaD = `M${X(xL).toFixed(1)},174`;
    const steps = 90;
    for (let i = 0; i <= steps; i++) {
      const gx = xL + ((xR - xL) * i) / steps;
      areaD += ` L${X(gx).toFixed(1)},${Y(pdf(gx, mu, sigma)).toFixed(1)}`;
    }
    areaD += ` L${X(xR).toFixed(1)},174 Z`;
    dyn.appendChild(mk('path', { d: areaD, fill: 'color-mix(in srgb, var(--primary) 24%, transparent)' }));

    // 完整钟形曲线
    let curveD = '';
    for (let i = 0; i <= 180; i++) {
      const gx = -5 + (10 * i) / 180;
      const gy = pdf(gx, mu, sigma);
      curveD += `${i === 0 ? 'M' : 'L'}${X(gx).toFixed(1)},${Y(gy).toFixed(1)}`;
    }
    dyn.appendChild(mk('path', { d: curveD, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));

    // 对称轴 x = μ
    const peakY = Y(pdf(mu, mu, sigma));
    dyn.appendChild(mk('line', { x1: X(mu), y1: peakY, x2: X(mu), y2: 174, stroke: '#D97706', 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }));
    dyn.appendChild(mk('text', { x: X(mu), y: Math.max(18, peakY - 8), 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: '#B45309' }, `μ=${mu.toFixed(1)} · ${PROBS[band]}`));

    const shapeNote = sigma <= 0.7 ? '高瘦集中' : sigma >= 1.2 ? '矮胖分散' : '标准中等';
    readout.innerHTML = `${renderTex(`X \\sim N(${mu.toFixed(1)},\\ ${sigma.toFixed(1)}^2)`, false)} · 形态：<strong>${shapeNote}</strong> · ${renderTex(`P(|X-\\mu|\\le ${band}\\sigma) \\approx ${PROBS[band].replace('%', '\\%')}`, false)}`;

    if (user && sigma <= 0.72 && band === 2 && !reached) {
      reached = true;
      onGoal();
    }
  };

  bandBar.querySelectorAll('[data-nb-band]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      state.band = Number(btn.dataset.nbBand);
      bandBar.querySelectorAll('[data-nb-band]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(true);
    });
  });

  draw(false);
  box.append(
    bandBar,
    svg,
    readout,
    makeSlider('\\mu', -2.0, 2.0, 0.5, state.mu, 1, (v) => { state.mu = v; draw(true); }).row,
    makeSlider('\\sigma', 0.5, 1.5, 0.1, state.sigma, 1, (v) => { state.sigma = v; draw(true); }).row
  );
}

const G2_LABS = {
  hs_line_circle: mountLineCircle,
  hs_seq_race: mountSeqRace,
  hs_deriv_tangent: mountDerivTangent,
  hs_normal_bell: mountNormalBell
};

export function mountG2Lab(container, preset, onGoalReached = () => {}) {
  if (!container || !G2_LABS[preset]) return false;
  container.innerHTML = '';
  G2_LABS[preset](container, onGoalReached);
  return true;
}
