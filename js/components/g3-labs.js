/**
 * 高三一轮保分核心数形互动实验室引擎（v1.8.0：独立模块，4 个高考核心 SVG 实验）
 * 覆盖：椭圆定长绳与焦点三角形、双曲线渐近线开口与离心率、数学期望重心跷跷板、解三角形余弦变脸与面积
 */

import { renderTex } from '../math-render.js';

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

/* ==================== 1. 椭圆焦点三角形与定长绳 ==================== */
function mountEllipseRope(box, onGoal) {
  const W = 340;
  const H = 212;
  const cx = 170;
  const cy = 112;
  const unit = 32;
  const a = 4.0;
  const state = { c: 2.4, deg: 30 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '椭圆定长绳与焦点三角形实验' });
  svg.appendChild(mk('line', { x1: 14, y1: cy, x2: W - 14, y2: cy, class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: cx, y1: 12, x2: cx, y2: H - 12, class: 'plot-axis' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const { c, deg } = state;
    const b = Math.sqrt(Math.max(0.2, a * a - c * c));
    const rad = (deg * Math.PI) / 180;
    const px = a * Math.cos(rad);
    const py = b * Math.sin(rad);

    const f1x = cx - c * unit;
    const f2x = cx + c * unit;
    const pPx = cx + px * unit;
    const pPy = cy - py * unit;

    const d1 = Math.hypot(px + c, py);
    const d2 = Math.hypot(px - c, py);
    const isTopVertex = Math.abs(deg - 90) <= 5 || Math.abs(deg - 270) <= 5;

    // 椭圆本体
    dyn.appendChild(mk('ellipse', {
      cx, cy, rx: a * unit, ry: b * unit,
      fill: 'color-mix(in srgb, var(--primary) 10%, transparent)',
      stroke: 'var(--primary)', 'stroke-width': 2.2
    }));

    // 焦半径双色绳 PF1 + PF2
    dyn.appendChild(mk('line', { x1: f1x, y1: cy, x2: pPx, y2: pPy, stroke: '#D97706', 'stroke-width': 2.6 }));
    dyn.appendChild(mk('line', { x1: f2x, y1: cy, x2: pPx, y2: pPy, stroke: 'var(--ok-text)', 'stroke-width': 2.6 }));

    if (isTopVertex) {
      // 高亮 a² = b² + c² 直角三角形
      dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: pPx, y2: pPy, stroke: 'var(--err-text)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }));
      dyn.appendChild(mk('text', { x: cx + 8, y: (cy + pPy) / 2, 'font-size': 11, 'font-weight': 700, fill: 'var(--err-text)' }, `b=${b.toFixed(1)}`));
    }

    // 焦点与动点 P
    dyn.appendChild(mk('circle', { cx: f1x, cy, r: 5, fill: 'var(--err-text)' }));
    dyn.appendChild(mk('circle', { cx: f2x, cy, r: 5, fill: 'var(--err-text)' }));
    dyn.appendChild(mk('text', { x: f1x, y: cy + 16, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--err-text)' }, 'F₁'));
    dyn.appendChild(mk('text', { x: f2x, y: cy + 16, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--err-text)' }, 'F₂'));
    dyn.appendChild(mk('circle', { cx: pPx, cy: pPy, r: 6.5, fill: 'var(--primary)', stroke: '#FFFFFF', 'stroke-width': 2 }));

    dyn.appendChild(mk('text', { x: 14, y: 22, 'font-size': 11.5, 'font-weight': 700, fill: 'var(--primary)' }, `绳长 |PF₁|+|PF₂| = 2a = ${(2 * a).toFixed(1)}`));
    dyn.appendChild(mk('text', { x: W - 14, y: 22, 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, fill: isTopVertex ? 'var(--ok-text)' : 'var(--text-muted)' }, isTopVertex ? '短轴顶点：|PF₁|=|PF₂|=a！' : `e = c/a = ${(c / a).toFixed(2)}`));

    readout.innerHTML = `<span style="color:#B45309;">${renderTex(`|PF_1|=${d1.toFixed(2)}`, false)}</span> + <span style="color:var(--ok-text);">${renderTex(`|PF_2|=${d2.toFixed(2)}`, false)}</span> = <strong>${(d1 + d2).toFixed(2)}</strong> · 焦点△周长 ${renderTex(`2a+2c=${(2 * a + 2 * c).toFixed(1)}`, false)}`;

    if (user && isTopVertex && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('\\theta', 0, 360, 15, state.deg, 0, (v) => { state.deg = v; draw(true); }).row,
    makeSlider('c', 1.0, 3.2, 0.2, state.c, 1, (v) => { state.c = v; draw(true); }).row
  );
}

/* ==================== 2. 双曲线渐近线开口与离心率 ==================== */
function mountHyperbolaAsym(box, onGoal) {
  const W = 340;
  const H = 212;
  const cx = 170;
  const cy = 106;
  const unit = 26;
  const a = 2.0;
  const state = { b: 1.0 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '双曲线渐近线与离心率实验' });
  svg.appendChild(mk('line', { x1: 14, y1: cy, x2: W - 14, y2: cy, class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: cx, y1: 10, x2: cx, y2: H - 10, class: 'plot-axis' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const b = state.b;
    const c = Math.hypot(a, b);
    const e = c / a;
    const slope = b / a;
    const isEquilateral = Math.abs(b - a) < 0.05;

    // 两条渐近线 y = ±(b/a)x
    const xLim = 5.8;
    [1, -1].forEach((sgn) => {
      const yLim = sgn * slope * xLim;
      dyn.appendChild(mk('line', {
        x1: cx - xLim * unit, y1: cy + yLim * unit,
        x2: cx + xLim * unit, y2: cy - yLim * unit,
        stroke: 'var(--err-text)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4', opacity: 0.78
      }));
    });

    // 双曲线左右两支
    [1, -1].forEach((side) => {
      let d = '';
      let pen = false;
      for (let i = -36; i <= 36; i++) {
        const t = i * 0.055;
        const x = side * a * Math.cosh(t);
        const y = b * Math.sinh(t);
        const px = cx + x * unit;
        const py = cy - y * unit;
        if (px >= 12 && px <= W - 12 && py >= 10 && py <= H - 10) {
          d += `${pen ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`;
          pen = true;
        } else pen = false;
      }
      dyn.appendChild(mk('path', { d, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
    });

    // 第一象限特征直角三角形 (0,0)-(a,0)-(a,b)（斜边恰为 c）
    const ax = cx + a * unit;
    const by = cy - b * unit;
    dyn.appendChild(mk('polygon', {
      points: `${cx},${cy} ${ax},${cy} ${ax},${by}`,
      fill: 'color-mix(in srgb, var(--ok-text) 22%, transparent)',
      stroke: 'var(--ok-text)', 'stroke-width': 1.8
    }));
    dyn.appendChild(mk('circle', { cx: cx + c * unit, cy, r: 4.5, fill: '#D97706' }));
    dyn.appendChild(mk('circle', { cx: cx - c * unit, cy, r: 4.5, fill: '#D97706' }));

    dyn.appendChild(mk('text', { x: 14, y: 22, 'font-size': 11.5, 'font-weight': 700, fill: 'var(--err-text)' }, `渐近线 y = ±${slope.toFixed(2)}x`));
    dyn.appendChild(mk('text', { x: W - 14, y: 22, 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, fill: isEquilateral ? 'var(--ok-text)' : 'var(--primary)' }, isEquilateral ? '等轴双曲线！e = √2 ≈ 1.41' : `离心率 e = ${e.toFixed(2)}`));

    readout.innerHTML = `${renderTex(`a=${a.toFixed(1)},\\ b=${b.toFixed(1)},\\ c=\\sqrt{a^2+b^2}=${c.toFixed(2)}`, false)} · ${renderTex(`e = \\frac{c}{a} = ${e.toFixed(2)}`, false)}`;

    if (user && isEquilateral && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('b', 1.0, 3.5, 0.5, state.b, 1, (v) => { state.b = v; draw(true); }).row
  );
}

/* ==================== 3. 数学期望重心跷跷板 ==================== */
function mountExpectSeesaw(box, onGoal) {
  const W = 340;
  const H = 198;
  const state = { shift: 0.2 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '数学期望重心跷跷板实验' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const getProbs = (t) => {
    // 严格保证 4 个概率均为正且总和为 1.00
    const p1 = +(0.45 - 0.40 * t).toFixed(2);
    const p2 = +(0.30 - 0.20 * t).toFixed(2);
    const p3 = +(0.15 + 0.15 * t).toFixed(2);
    const p4 = +(1 - p1 - p2 - p3).toFixed(2);
    return [p1, p2, p3, p4];
  };

  const draw = (user = false) => {
    grp.innerHTML = '';
    const probs = getProbs(state.shift);
    const xs = [1, 2, 3, 4];
    const ex = xs.reduce((acc, x, i) => acc + x * probs[i], 0);
    const beamY = 142;
    const X = (v) => 44 + ((v - 1) / 3) * (W - 88);

    // 跷跷板横梁
    grp.appendChild(mk('line', { x1: 28, y1: beamY, x2: W - 28, y2: beamY, stroke: 'var(--text)', 'stroke-width': 4, 'stroke-linecap': 'round' }));

    const colors = ['#60A5FA', '#3B82F6', '#2563EB', '#1D4ED8'];
    xs.forEach((x, i) => {
      const p = probs[i];
      const bx = X(x);
      const bh = Math.max(10, p * 170);
      grp.appendChild(mk('rect', {
        x: bx - 22, y: beamY - bh - 2, width: 44, height: bh, rx: 6,
        fill: colors[i], opacity: 0.85
      }));
      grp.appendChild(mk('text', { x: bx, y: beamY - bh - 8, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' }, p.toFixed(2)));
      grp.appendChild(mk('text', { x: bx, y: beamY + 17, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--text-muted)' }, `X=${x}`));
    });

    // 重心支点三角形（E(X)）
    const fx = X(ex);
    const hitGoal = ex >= 3.0;
    const fulcrumCol = hitGoal ? 'var(--ok-text)' : '#D97706';
    grp.appendChild(mk('polygon', {
      points: `${fx},${beamY + 2} ${fx - 13},${beamY + 26} ${fx + 13},${beamY + 26}`,
      fill: fulcrumCol
    }));
    grp.appendChild(mk('text', { x: fx, y: beamY + 42, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: fulcrumCol }, `重心 E(X) = ${ex.toFixed(2)}`));
    grp.appendChild(mk('text', { x: 14, y: 20, 'font-size': 11, 'font-weight': 700, fill: 'var(--ok-text)' }, '总概率 ∑p = 1.00（守恒）'));

    readout.innerHTML = `${renderTex(`E(X) = 1(${probs[0].toFixed(2)})+2(${probs[1].toFixed(2)})+3(${probs[2].toFixed(2)})+4(${probs[3].toFixed(2)}) = ${ex.toFixed(2)}`, false)}`;

    if (user && hitGoal && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('w', 0, 1, 0.1, state.shift, 1, (v) => { state.shift = v; draw(true); }).row
  );
}

/* ==================== 4. 解三角形余弦变脸与面积 ==================== */
function mountTriSineCos(box, onGoal) {
  const W = 340;
  const H = 208;
  const a = 4.0;
  const state = { b: 3.0, degC: 60 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '解三角形余弦定理与面积变化实验' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const { b, degC } = state;
    const rad = (degC * Math.PI) / 180;
    const cosC = Math.cos(rad);
    const sinC = Math.sin(rad);
    const c = Math.sqrt(a * a + b * b - 2 * a * b * cosC);
    const area = 0.5 * a * b * sinC;

    const unit = 27;
    // C 点放在偏中左下方，留足钝角向左展开的空间
    const cx = 148;
    const cy = 166;
    const bx = cx + a * unit;
    const by = cy;
    const ax = cx + b * Math.cos(rad) * unit;
    const ay = cy - b * Math.sin(rad) * unit;

    const isRight = Math.abs(degC - 90) < 1;
    const isObtuse = degC > 90;
    const col = isRight ? '#D97706' : isObtuse ? 'var(--err-text)' : 'var(--primary)';

    grp.appendChild(mk('polygon', {
      points: `${cx},${cy} ${bx},${by} ${ax.toFixed(1)},${ay.toFixed(1)}`,
      fill: `color-mix(in srgb, ${col} 15%, transparent)`,
      stroke: 'var(--text)', 'stroke-width': 1.8
    }));
    // 高亮对边 c（AB）
    grp.appendChild(mk('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: col, 'stroke-width': 3.2, 'stroke-linecap': 'round' }));

    if (isRight) {
      grp.appendChild(mk('polyline', { points: `${cx + 12},${cy} ${cx + 12},${cy - 12} ${cx},${cy - 12}`, fill: 'none', stroke: '#D97706', 'stroke-width': 2 }));
    }

    grp.appendChild(mk('text', { x: cx - 12, y: cy + 16, 'font-size': 11.5, 'font-weight': 700, fill: 'var(--text)' }, `C (${degC}°)`));
    grp.appendChild(mk('text', { x: bx + 6, y: by + 16, 'font-size': 11.5, 'font-weight': 700, fill: 'var(--text)' }, 'B'));
    grp.appendChild(mk('text', { x: ax, y: ay - 8, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--text)' }, 'A'));

    grp.appendChild(mk('text', { x: (cx + bx) / 2, y: cy + 18, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--text-muted)' }, `a=${a.toFixed(1)}`));
    grp.appendChild(mk('text', { x: (ax + bx) / 2 + 12, y: (ay + by) / 2 - 4, 'font-size': 12, 'font-weight': 700, fill: col }, `c=${c.toFixed(2)}`));

    const badge = isRight ? '直角：cosC=0 退化为勾股！' : isObtuse ? '钝角：cosC<0 → c² > a²+b²' : '锐角：cosC>0 → c² < a²+b²';
    grp.appendChild(mk('text', { x: W - 14, y: 22, 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, fill: col }, badge));

    readout.innerHTML = `${renderTex(`c = \\sqrt{a^2+b^2-2ab\\cos ${degC}^\\circ} = ${c.toFixed(2)}`, false)} · 面积 ${renderTex(`S = \\frac{1}{2}ab\\sin C = ${area.toFixed(2)}`, false)}`;

    if (user && degC >= 120 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('C', 30, 150, 15, state.degC, 0, (v) => { state.degC = v; draw(true); }).row,
    makeSlider('b', 2.5, 4.5, 0.5, state.b, 1, (v) => { state.b = v; draw(true); }).row
  );
}

const G3_LABS = {
  hs_ellipse_rope: mountEllipseRope,
  hs_hyperbola_asym: mountHyperbolaAsym,
  hs_expect_seesaw: mountExpectSeesaw,
  hs_tri_sine_cos: mountTriSineCos
};

export function mountG3Lab(container, preset, onGoalReached = () => {}) {
  if (!container || !G3_LABS[preset]) return false;
  container.innerHTML = '';
  G3_LABS[preset](container, onGoalReached);
  return true;
}
