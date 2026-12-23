/**
 * 初中核心数形互动实验室引擎（v1.4.0：14 个纯离线 SVG 交互实验）
 * 复用统一设计系统变量，完美适配浅色/深色护眼主题与达标检测回调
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

function fmtSigned(n) {
  return n >= 0 ? `+ ${n}` : `- ${Math.abs(n)}`;
}

/* ==================== 1. 数轴与绝对值距离 ==================== */
function mountAbsDistance(box, onGoal) {
  const W = 340;
  const H = 148;
  const state = { a: 1, r: 2, x: 4.5 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '数轴与绝对值距离互动图' });
  const X = (v) => ((v + 6) / 12) * (W - 36) + 18;
  const axisY = 92;

  const band = mk('rect', { y: axisY - 12, height: 24, rx: 12, fill: 'color-mix(in srgb, var(--ok-text) 18%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.5 });
  svg.appendChild(band);

  svg.appendChild(mk('line', { x1: 12, y1: axisY, x2: W - 12, y2: axisY, class: 'plot-axis' }));
  svg.appendChild(mk('path', { d: `M${W - 10},${axisY} l-7,-3.5 l0,7 z`, class: 'plot-arrow' }));

  for (let i = -5; i <= 5; i++) {
    const px = X(i);
    svg.appendChild(mk('line', { x1: px, y1: axisY - 5, x2: px, y2: axisY + 5, class: 'plot-axis' }));
    svg.appendChild(mk('text', { x: px, y: axisY + 22, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--text-muted)' }, i));
  }

  const arc = mk('path', { fill: 'none', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  const distTagBg = mk('rect', { rx: 8, height: 22, fill: 'var(--surface)', stroke: 'var(--primary-border)', 'stroke-width': 1.2 });
  const distTag = mk('text', { 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--primary)' });
  const aDot = mk('circle', { cy: axisY, r: 6, fill: 'var(--primary)' });
  const aLbl = mk('text', { y: axisY + 38, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' });
  const xDot = mk('circle', { cy: axisY, r: 7.5, stroke: '#FFFFFF', 'stroke-width': 2 });
  const xLbl = mk('text', { y: axisY - 18, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 });
  svg.append(arc, distTagBg, distTag, aDot, aLbl, xDot, xLbl);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    const dist = Math.abs(state.x - state.a);
    const inside = dist <= state.r + 0.001;
    const onEdge = Math.abs(dist - state.r) <= 0.05;
    const col = inside ? 'var(--ok-text)' : 'var(--err-text)';

    const leftX = X(Math.max(-6, state.a - state.r));
    const rightX = X(Math.min(6, state.a + state.r));
    band.setAttribute('x', leftX);
    band.setAttribute('width', Math.max(4, rightX - leftX));

    const ax = X(state.a);
    const xx = X(state.x);
    aDot.setAttribute('cx', ax);
    aLbl.setAttribute('x', ax);
    aLbl.textContent = `中心 a=${state.a}`;
    xDot.setAttribute('cx', xx);
    xDot.setAttribute('fill', col);
    xLbl.setAttribute('x', xx);
    xLbl.setAttribute('fill', col);
    xLbl.textContent = `x=${state.x.toFixed(1)}`;

    const midX = (ax + xx) / 2;
    const lift = Math.min(54, Math.max(24, Math.abs(xx - ax) * 0.35 + 18));
    arc.setAttribute('d', Math.abs(xx - ax) < 1 ? '' : `M${ax},${axisY - 6} Q${midX},${axisY - lift} ${xx},${axisY - 6}`);
    arc.setAttribute('stroke', col);

    const tagY = Math.max(18, axisY - lift * 0.72 - 8);
    distTagBg.setAttribute('x', midX - 44);
    distTagBg.setAttribute('y', tagY - 14);
    distTagBg.setAttribute('width', 88);
    distTag.setAttribute('x', midX);
    distTag.setAttribute('y', tagY + 1);
    distTag.textContent = `距离 = ${dist.toFixed(1)}`;
    distTag.setAttribute('fill', col);

    const status = onEdge ? '刚好踩在边界上！' : inside ? '在绿色区间内（小于 r）' : '跑出区间外（大于 r）';
    readout.innerHTML = `${renderTex(`|x - (${state.a})| = ${dist.toFixed(1)}`, false)} · 半径 ${renderTex(`r=${state.r.toFixed(1)}`, false)} · <strong style="color:${col};">${status}</strong>`;

    if (user && onEdge && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('x', -5.5, 5.5, 0.5, state.x, 1, (v) => { state.x = v; draw(true); }).row,
    makeSlider('a', -2, 2, 1, state.a, 0, (v) => { state.a = v; draw(true); }).row,
    makeSlider('r', 1, 3, 0.5, state.r, 1, (v) => { state.r = v; draw(true); }).row
  );
}

/* ==================== 2. 数轴镜像与不等式变号 ==================== */
function mountIneqMirror(box, onGoal) {
  const W = 340;
  const H = 176;
  const A = -1;
  const B = 2;
  const state = { c: 2 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '不等式乘负数镜像翻转图' });
  const X = (v) => ((v + 7) / 14) * (W - 32) + 16;
  const y1 = 44;
  const y2 = 132;

  svg.appendChild(mk('text', { x: 14, y: 20, 'font-size': 11, fill: 'var(--text-muted)' }, '原数轴：-1 < 2'));
  svg.appendChild(mk('text', { x: 14, y: 112, 'font-size': 11, fill: 'var(--text-muted)' }, '同乘 c 后：'));
  [y1, y2].forEach((yy) => {
    svg.appendChild(mk('line', { x1: 12, y1: yy, x2: W - 12, y2: yy, class: 'plot-axis' }));
    svg.appendChild(mk('path', { d: `M${W - 10},${yy} l-7,-3.5 l0,7 z`, class: 'plot-arrow' }));
    svg.appendChild(mk('line', { x1: X(0), y1: yy - 6, x2: X(0), y2: yy + 6, stroke: 'var(--text-muted)', 'stroke-width': 1.5 }));
    svg.appendChild(mk('text', { x: X(0), y: yy + 19, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--text-muted)' }, '0'));
  });

  const mirrorLine = mk('line', { x1: X(0), y1: 24, x2: X(0), y2: 158, stroke: 'var(--err-text)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4', opacity: 0.25 });
  const linkA = mk('line', { 'stroke-width': 2.2, 'stroke-dasharray': '4 3', stroke: 'var(--primary)' });
  const linkB = mk('line', { 'stroke-width': 2.2, 'stroke-dasharray': '4 3', stroke: '#D97706' });
  const dotA1 = mk('circle', { cx: X(A), cy: y1, r: 6.5, fill: 'var(--primary)' });
  const dotB1 = mk('circle', { cx: X(B), cy: y1, r: 6.5, fill: '#D97706' });
  const lblA1 = mk('text', { x: X(A), y: y1 - 11, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--primary)' }, 'a=-1');
  const lblB1 = mk('text', { x: X(B), y: y1 - 11, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: '#D97706' }, 'b=2');

  const dotA2 = mk('circle', { cy: y2, r: 7, fill: 'var(--primary)' });
  const dotB2 = mk('circle', { cy: y2, r: 7, fill: '#D97706' });
  const lblA2 = mk('text', { y: y2 + 28, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--primary)' });
  const lblB2 = mk('text', { y: y2 + 28, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: '#D97706' });
  const badge = mk('text', { x: W / 2, y: 92, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700 });

  svg.append(mirrorLine, linkA, linkB, dotA1, dotB1, lblA1, lblB1, dotA2, dotB2, lblA2, lblB2, badge);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    const ca = +(A * state.c).toFixed(1);
    const cb = +(B * state.c).toFixed(1);
    const ax2 = X(ca);
    const bx2 = X(cb);

    linkA.setAttribute('x1', X(A)); linkA.setAttribute('y1', y1 + 6); linkA.setAttribute('x2', ax2); linkA.setAttribute('y2', y2 - 6);
    linkB.setAttribute('x1', X(B)); linkB.setAttribute('y1', y1 + 6); linkB.setAttribute('x2', bx2); linkB.setAttribute('y2', y2 - 6);
    dotA2.setAttribute('cx', ax2);
    dotB2.setAttribute('cx', bx2);
    lblA2.setAttribute('x', ax2); lblA2.textContent = `${ca}`;
    lblB2.setAttribute('x', bx2); lblB2.textContent = `${cb}`;

    const flipped = state.c < 0;
    const isZero = Math.abs(state.c) < 0.01;
    mirrorLine.setAttribute('opacity', flipped ? 0.85 : 0.2);

    if (isZero) {
      badge.textContent = '乘以 0：两点缩到原点重合';
      badge.setAttribute('fill', 'var(--text-muted)');
      readout.innerHTML = `${renderTex('0 = 0', false)}（乘 0 失去大小关系）`;
    } else if (flipped) {
      badge.textContent = '镜像翻转！连线交叉 → 不等号掉头';
      badge.setAttribute('fill', 'var(--err-text)');
      readout.innerHTML = `${renderTex(`${ca} > ${cb}`, false)} · <strong style="color:var(--err-text);">方向反转（&lt; 变 &gt;）</strong>`;
    } else {
      badge.textContent = '正数缩放：左右顺序不变';
      badge.setAttribute('fill', 'var(--ok-text)');
      readout.innerHTML = `${renderTex(`${ca} < ${cb}`, false)} · <strong style="color:var(--ok-text);">方向不变</strong>`;
    }

    if (user && state.c <= -1 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('c', -3, 3, 0.5, state.c, 1, (v) => { state.c = v; draw(true); }).row
  );
}

/* ==================== 3. 乘法公式面积实验室 ==================== */
function mountMulArea(box, onGoal) {
  const W = 340;
  const H = 224;
  const state = { a: 3, b: 1, mode: 'square' }; // 'square' | 'diff'
  let reached = false;

  const modeBar = document.createElement('div');
  modeBar.className = 'seg-pills';
  modeBar.style.marginBottom = '10px';
  modeBar.innerHTML = `
    <button type="button" class="seg-pill active" data-mul-mode="square">完全平方 (a+b)²</button>
    <button type="button" class="seg-pill" data-mul-mode="diff">平方差 a²-b²</button>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '乘法公式面积切拼图' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const { a, b, mode } = state;

    if (mode === 'square') {
      const total = a + b;
      const side = 166;
      const ox = 87;
      const oy = 32;
      const sa = (a / total) * side;
      const sb = (b / total) * side;

      const blocks = [
        { x: ox, y: oy, w: sa, h: sa, fill: 'color-mix(in srgb, var(--primary) 22%, transparent)', stroke: 'var(--primary)', t1: 'a²', t2: `${a * a}`, c: 'var(--primary)' },
        { x: ox + sa, y: oy, w: sb, h: sa, fill: 'color-mix(in srgb, var(--ok-text) 20%, transparent)', stroke: 'var(--ok-text)', t1: 'ab', t2: `${a * b}`, c: 'var(--ok-text)' },
        { x: ox, y: oy + sa, w: sa, h: sb, fill: 'color-mix(in srgb, var(--ok-text) 20%, transparent)', stroke: 'var(--ok-text)', t1: 'ab', t2: `${a * b}`, c: 'var(--ok-text)' },
        { x: ox + sa, y: oy + sa, w: sb, h: sb, fill: 'color-mix(in srgb, #D97706 24%, transparent)', stroke: '#D97706', t1: 'b²', t2: `${b * b}`, c: '#B45309' }
      ];
      blocks.forEach((bk) => {
        grp.appendChild(mk('rect', { x: bk.x, y: bk.y, width: bk.w, height: bk.h, fill: bk.fill, stroke: bk.stroke, 'stroke-width': 1.8, rx: 3 }));
        if (bk.w > 24 && bk.h > 22) {
          grp.appendChild(mk('text', { x: bk.x + bk.w / 2, y: bk.y + bk.h / 2 - 2, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, fill: bk.c }, bk.t1));
          grp.appendChild(mk('text', { x: bk.x + bk.w / 2, y: bk.y + bk.h / 2 + 13, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--text-muted)' }, `= ${bk.t2}`));
        }
      });

      grp.appendChild(mk('text', { x: ox + sa / 2, y: oy - 8, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--primary)' }, `a=${a}`));
      grp.appendChild(mk('text', { x: ox + sa + sb / 2, y: oy - 8, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#B45309' }, `b=${b}`));
      grp.appendChild(mk('text', { x: ox - 10, y: oy + sa / 2 + 4, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: 'var(--primary)' }, `a`));
      grp.appendChild(mk('text', { x: ox - 10, y: oy + sa + sb / 2 + 4, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: '#B45309' }, `b`));

      readout.innerHTML = `${renderTex(`(${a}+${b})^2 = ${a * a} + 2\\times${a * b} + ${b * b} = ${(a + b) ** 2}`, false)}`;
    } else {
      const safeA = Math.max(a, b + 1);
      const scale = 18;
      const wA = safeA * scale;
      const wB = b * scale;
      const ox = 24;
      const oy = 46;

      // 左侧：a² 挖掉 b²
      grp.appendChild(mk('rect', { x: ox, y: oy, width: wA, height: wA - wB, fill: 'color-mix(in srgb, var(--primary) 22%, transparent)', stroke: 'var(--primary)', 'stroke-width': 1.6, rx: 3 }));
      grp.appendChild(mk('rect', { x: ox, y: oy + wA - wB, width: wA - wB, height: wB, fill: 'color-mix(in srgb, var(--ok-text) 22%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.6, rx: 3 }));
      grp.appendChild(mk('rect', { x: ox + wA - wB, y: oy + wA - wB, width: wB, height: wB, fill: 'none', stroke: 'var(--err-text)', 'stroke-width': 1.5, 'stroke-dasharray': '4 3', rx: 3 }));
      grp.appendChild(mk('text', { x: ox + wA - wB / 2, y: oy + wA - wB / 2 + 4, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--err-text)' }, `-b²`));
      grp.appendChild(mk('text', { x: ox + wA / 2, y: oy - 10, 'text-anchor': 'middle', 'font-size': 11.5, fill: 'var(--text-muted)' }, `挖去 b²`));

      // 箭头
      grp.appendChild(mk('text', { x: 162, y: oy + 52, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 700, fill: 'var(--primary)' }, '→'));

      // 右侧：拼成长 (a+b) 宽 (a-b) 的长方形
      const rx = 182;
      const rScale = Math.min(16, 138 / (safeA + b));
      const rw1 = safeA * rScale;
      const rw2 = b * rScale;
      const rh = (safeA - b) * rScale;
      grp.appendChild(mk('rect', { x: rx, y: oy + 14, width: rw1, height: rh, fill: 'color-mix(in srgb, var(--primary) 22%, transparent)', stroke: 'var(--primary)', 'stroke-width': 1.6, rx: 3 }));
      grp.appendChild(mk('rect', { x: rx + rw1, y: oy + 14, width: rw2, height: rh, fill: 'color-mix(in srgb, var(--ok-text) 22%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.6, rx: 3 }));
      grp.appendChild(mk('text', { x: rx + (rw1 + rw2) / 2, y: oy + 4, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--primary)' }, `宽 a+b = ${safeA + b}`));
      grp.appendChild(mk('text', { x: rx + (rw1 + rw2) / 2, y: oy + rh + 32, 'text-anchor': 'middle', 'font-size': 11.5, fill: 'var(--ok-text)' }, `高 a-b = ${safeA - b}`));

      readout.innerHTML = `${renderTex(`${safeA}^2 - ${b}^2 = (${safeA}+${b})(${safeA}-${b}) = ${safeA * safeA - b * b}`, false)}`;
    }

    if (user && (a + b) ** 2 === 36 && !reached) {
      reached = true;
      onGoal();
    }
  };

  modeBar.querySelectorAll('[data-mul-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mulMode;
      modeBar.querySelectorAll('[data-mul-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(true);
    });
  });

  draw(false);
  box.append(
    modeBar,
    svg,
    readout,
    makeSlider('a', 2, 5, 1, state.a, 0, (v) => { state.a = v; draw(true); }).row,
    makeSlider('b', 1, 4, 1, state.b, 0, (v) => { state.b = v; draw(true); }).row
  );
}

/* ==================== 4. 十字相乘拼长方形 ==================== */
function mountCrossRect(box, onGoal) {
  const W = 340;
  const H = 200;
  const state = { p: 1, q: 2 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '十字相乘面积拼图' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const { p, q } = state;
    const ox = 48;
    const oy = 32;
    const xSize = 86;
    const pSize = Math.max(38, Math.abs(p) * 14 + 26);
    const qSize = Math.max(36, Math.abs(q) * 12 + 24);

    const pCol = p >= 0 ? 'var(--ok-text)' : 'var(--err-text)';
    const qCol = q >= 0 ? 'var(--ok-text)' : 'var(--err-text)';
    const pqCol = p * q >= 0 ? '#D97706' : 'var(--err-text)';

    const rects = [
      { x: ox, y: oy, w: xSize, h: xSize, c: 'var(--primary)', lbl: 'x²' },
      { x: ox + xSize, y: oy, w: pSize, h: xSize, c: pCol, lbl: `${p >= 0 ? '+' : ''}${p}x` },
      { x: ox, y: oy + xSize, w: xSize, h: qSize, c: qCol, lbl: `${q >= 0 ? '+' : ''}${q}x` },
      { x: ox + xSize, y: oy + xSize, w: pSize, h: qSize, c: pqCol, lbl: `${p * q >= 0 ? '+' : ''}${p * q}` }
    ];
    rects.forEach((r) => {
      grp.appendChild(mk('rect', {
        x: r.x, y: r.y, width: r.w, height: r.h, rx: 4,
        fill: `color-mix(in srgb, ${r.c} 18%, transparent)`,
        stroke: r.c, 'stroke-width': 1.7
      }));
      grp.appendChild(mk('text', { x: r.x + r.w / 2, y: r.y + r.h / 2 + 4, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: r.c }, r.lbl));
    });

    grp.appendChild(mk('text', { x: ox + xSize / 2, y: oy - 9, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--primary)' }, 'x'));
    grp.appendChild(mk('text', { x: ox + xSize + pSize / 2, y: oy - 9, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: pCol }, `${p >= 0 ? '+' : ''}${p}`));
    grp.appendChild(mk('text', { x: ox - 10, y: oy + xSize / 2 + 4, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: 'var(--primary)' }, 'x'));
    grp.appendChild(mk('text', { x: ox - 10, y: oy + xSize + qSize / 2 + 4, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: qCol }, `${q >= 0 ? '+' : ''}${q}`));

    // 右侧十字交叉速记图
    const cx = 258;
    const cy = 96;
    grp.appendChild(mk('text', { x: cx - 26, y: cy - 22, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: 'var(--primary)' }, '1'));
    grp.appendChild(mk('text', { x: cx - 26, y: cy + 28, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: 'var(--primary)' }, '1'));
    grp.appendChild(mk('text', { x: cx + 30, y: cy - 22, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: pCol }, `${p >= 0 ? '+' : ''}${p}`));
    grp.appendChild(mk('text', { x: cx + 30, y: cy + 28, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: qCol }, `${q >= 0 ? '+' : ''}${q}`));
    grp.appendChild(mk('line', { x1: cx - 14, y1: cy - 22, x2: cx + 16, y2: cy + 20, stroke: 'var(--plot-axis)', 'stroke-width': 1.6 }));
    grp.appendChild(mk('line', { x1: cx - 14, y1: cy + 20, x2: cx + 16, y2: cy - 22, stroke: 'var(--plot-axis)', 'stroke-width': 1.6 }));
    grp.appendChild(mk('text', { x: cx, y: cy + 56, 'text-anchor': 'middle', 'font-size': 11.5, fill: 'var(--text-muted)' }, `和=${p + q}  积=${p * q}`));

    const sum = p + q;
    const prod = p * q;
    const mid = sum === 0 ? '' : ` ${fmtSigned(sum)}x`;
    const tail = prod === 0 ? '' : ` ${fmtSigned(prod)}`;
    readout.innerHTML = `${renderTex(`(x ${fmtSigned(p)})(x ${fmtSigned(q)}) = x^2${mid}${tail}`, false)}`;

    if (user && sum === 5 && prod === 6 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('p', -4, 5, 1, state.p, 0, (v) => { state.p = v; draw(true); }).row,
    makeSlider('q', -4, 5, 1, state.q, 0, (v) => { state.q = v; draw(true); }).row
  );
}

/* ==================== 5. 配方法几何补角 ==================== */
function mountCompleteSq(box, onGoal) {
  const W = 340;
  const H = 212;
  const state = { b: 2, filled: false };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '配方法几何补角图' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const fillBtn = document.createElement('button');
  fillBtn.type = 'button';
  fillBtn.className = 'btn btn-soft btn-sm btn-block mt-8';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const half = state.b / 2;
    const ox = 78;
    const oy = 30;
    const xW = 94;
    const hW = half * 16;

    grp.appendChild(mk('rect', { x: ox, y: oy, width: xW, height: xW, rx: 4, fill: 'color-mix(in srgb, var(--primary) 22%, transparent)', stroke: 'var(--primary)', 'stroke-width': 1.8 }));
    grp.appendChild(mk('text', { x: ox + xW / 2, y: oy + xW / 2 + 5, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, fill: 'var(--primary)' }, 'x²'));

    // 右侧与下侧各贴一半 (b/2)x
    grp.appendChild(mk('rect', { x: ox + xW, y: oy, width: hW, height: xW, rx: 4, fill: 'color-mix(in srgb, var(--ok-text) 20%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.7 }));
    grp.appendChild(mk('text', { x: ox + xW + hW / 2, y: oy + xW / 2 + 4, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--ok-text)' }, `${half}x`));

    grp.appendChild(mk('rect', { x: ox, y: oy + xW, width: xW, height: hW, rx: 4, fill: 'color-mix(in srgb, var(--ok-text) 20%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.7 }));
    grp.appendChild(mk('text', { x: ox + xW / 2, y: oy + xW + hW / 2 + 4, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--ok-text)' }, `${half}x`));

    // 右下角缺口 (b/2)²
    grp.appendChild(mk('rect', {
      x: ox + xW, y: oy + xW, width: hW, height: hW, rx: 4,
      fill: state.filled ? 'color-mix(in srgb, #D97706 28%, transparent)' : 'color-mix(in srgb, var(--err-text) 10%, transparent)',
      stroke: state.filled ? '#D97706' : 'var(--err-text)',
      'stroke-width': 1.8,
      'stroke-dasharray': state.filled ? 'none' : '5 3'
    }));
    grp.appendChild(mk('text', {
      x: ox + xW + hW / 2, y: oy + xW + hW / 2 + 4,
      'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: state.filled ? '#B45309' : 'var(--err-text)'
    }, state.filled ? `+${half * half}` : `缺 ${half * half}`));

    grp.appendChild(mk('text', { x: ox + xW / 2, y: oy - 9, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--primary)' }, 'x'));
    grp.appendChild(mk('text', { x: ox + xW + hW / 2, y: oy - 9, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--ok-text)' }, `${half}`));

    fillBtn.textContent = state.filled ? '已补齐大正方形（点此恢复缺口）' : `点击补上右下角缺口 (+${half * half})`;
    readout.innerHTML = state.filled
      ? `${renderTex(`x^2 + ${state.b}x = (x + ${half})^2 - ${half * half}`, false)}`
      : `${renderTex(`x^2 + ${state.b}x`, false)} 右下角还缺一块 ${renderTex(`${half}^2 = ${half * half}`, false)} 的小正方形`;

    if (user && state.b === 6 && state.filled && !reached) {
      reached = true;
      onGoal();
    }
  };

  fillBtn.addEventListener('click', () => {
    state.filled = !state.filled;
    draw(true);
  });

  draw(false);
  box.append(
    svg,
    readout,
    fillBtn,
    makeSlider('b', 2, 8, 2, state.b, 0, (v) => { state.b = v; draw(true); }).row
  );
}

/* ==================== 6. 一次函数与斜率楼梯 ==================== */
function mountLineStairs(box, onGoal) {
  const W = 340;
  const H = 216;
  const state = { k: 1, b: 0 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '一次函数与斜率楼梯图' });
  const X = (x) => ((x + 4) / 8) * (W - 32) + 16;
  const Y = (y) => ((5 - y) / 10) * (H - 24) + 12;

  for (let gx = -4; gx <= 4; gx++) {
    svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  }
  for (let gy = -4; gy <= 4; gy++) {
    svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  }
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const { k, b } = state;
    const xL = -4;
    const xR = 4;
    const col = k > 0 ? 'var(--primary)' : k < 0 ? 'var(--err-text)' : 'var(--ok-text)';

    // 画 2 级楼梯（从 x=0 到 x=1，以及 x=1 到 x=2）
    [0, 1].forEach((sx) => {
      const sy = k * sx + b;
      const ny = k * (sx + 1) + b;
      if (Math.abs(sy) <= 5.5 && Math.abs(ny) <= 5.5) {
        dyn.appendChild(mk('polygon', {
          points: `${X(sx)},${Y(sy)} ${X(sx + 1)},${Y(sy)} ${X(sx + 1)},${Y(ny)}`,
          fill: `color-mix(in srgb, ${col} 18%, transparent)`,
          stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': '4 2'
        }));
        if (sx === 0) {
          dyn.appendChild(mk('text', { x: (X(0) + X(1)) / 2, y: Y(sy) + (k >= 0 ? 13 : -6), 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: 'var(--text-muted)' }, '+1'));
          dyn.appendChild(mk('text', { x: X(1) + 6, y: (Y(sy) + Y(ny)) / 2 + 4, 'font-size': 11, 'font-weight': 700, fill: col }, `${k >= 0 ? '+' : ''}${k.toFixed(1)}`));
        }
      }
    });

    dyn.appendChild(mk('line', { x1: X(xL), y1: Y(k * xL + b), x2: X(xR), y2: Y(k * xR + b), stroke: col, 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
    dyn.appendChild(mk('circle', { cx: X(0), cy: Y(b), r: 5, fill: '#D97706', stroke: '#FFFFFF', 'stroke-width': 1.5 }));

    const mood = k > 0 ? '往上爬坡（递增）' : k < 0 ? '往下滑坡（递减）' : '水平不爬坡（常数）';
    const bPart = b === 0 ? '' : ` ${fmtSigned(b)}`;
    readout.innerHTML = `${renderTex(`y = ${k.toFixed(1)}x${bPart}`, false)} · <strong style="color:${col};">${mood}</strong>`;

    if (user && k <= -1 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('k', -2.5, 2.5, 0.5, state.k, 1, (v) => { state.k = v; draw(true); }).row,
    makeSlider('b', -3, 3, 1, state.b, 0, (v) => { state.b = v; draw(true); }).row
  );
}

/* ==================== 7. 双根抛物线与韦达联动 ==================== */
function mountVietaRoots(box, onGoal) {
  const W = 340;
  const H = 216;
  const state = { x1: -1, x2: 3 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '双根抛物线与韦达联动图' });
  const X = (x) => ((x + 5) / 10) * (W - 30) + 15;
  const Y = (y) => ((8 - y) / 15) * (H - 22) + 11;

  for (let gx = -4; gx <= 4; gx++) svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  for (let gy = -6; gy <= 6; gy += 2) svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));

  const axisLine = mk('line', { y1: 10, y2: H - 10, stroke: '#8B5CF6', 'stroke-width': 1.8, 'stroke-dasharray': '5 3' });
  const curve = mk('path', { fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  const r1Dot = mk('circle', { cy: Y(0), r: 6, fill: 'var(--err-text)', stroke: '#FFFFFF', 'stroke-width': 1.5 });
  const r2Dot = mk('circle', { cy: Y(0), r: 6, fill: 'var(--err-text)', stroke: '#FFFFFF', 'stroke-width': 1.5 });
  const cDot = mk('circle', { cx: X(0), r: 5, fill: '#D97706' });
  const axisLbl = mk('text', { y: 24, 'font-size': 11, 'font-weight': 700, fill: '#8B5CF6' });
  svg.append(axisLine, curve, r1Dot, r2Dot, cDot, axisLbl);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    const { x1, x2 } = state;
    const sum = +(x1 + x2).toFixed(2);
    const prod = +(x1 * x2).toFixed(2);
    const mid = sum / 2;

    let d = '';
    let pen = false;
    for (let i = 0; i <= 180; i++) {
      const x = -5 + (10 * i) / 180;
      const y = (x - x1) * (x - x2);
      if (y >= -9 && y <= 10) {
        d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
        pen = true;
      } else {
        pen = false;
      }
    }
    curve.setAttribute('d', d);
    axisLine.setAttribute('x1', X(mid));
    axisLine.setAttribute('x2', X(mid));
    axisLbl.setAttribute('x', Math.min(W - 88, Math.max(18, X(mid) + 6)));
    axisLbl.textContent = `对称轴 x=${mid.toFixed(1)}`;
    r1Dot.setAttribute('cx', X(x1));
    r2Dot.setAttribute('cx', X(x2));
    cDot.setAttribute('cy', Y(Math.max(-6.8, Math.min(7.8, prod))));

    const bCoeff = -sum;
    const bTxt = bCoeff === 0 ? '' : ` ${fmtSigned(bCoeff)}x`;
    const cTxt = prod === 0 ? '' : ` ${fmtSigned(prod)}`;
    readout.innerHTML = `${renderTex(`y = x^2${bTxt}${cTxt}`, false)}<br>${renderTex(`x_1+x_2 = ${sum}`, false)} &nbsp;·&nbsp; ${renderTex(`x_1 x_2 = ${prod}`, false)}`;

    if (user && Math.abs(sum) < 0.05 && Math.abs(x1 - x2) >= 0.9 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('x_1', -4, 4, 0.5, state.x1, 1, (v) => { state.x1 = v; draw(true); }).row,
    makeSlider('x_2', -4, 4, 0.5, state.x2, 1, (v) => { state.x2 = v; draw(true); }).row
  );
}

/* ==================== 8. 勾股面积与特殊角三角比 ==================== */
function mountPythagorasTrig(box, onGoal) {
  const W = 340;
  const H = 216;
  const state = { a: 2, b: 3 };
  let reached = false;

  const quickBar = document.createElement('div');
  quickBar.className = 'learner-chip-row';
  quickBar.style.marginBottom = '10px';
  quickBar.innerHTML = `
    <button type="button" class="learner-chip" data-tri-preset="30">30° 特殊角</button>
    <button type="button" class="learner-chip" data-tri-preset="45">45° 等腰</button>
    <button type="button" class="learner-chip" data-tri-preset="60">60° 特殊角</button>
    <button type="button" class="learner-chip" data-tri-preset="345">3-4-5 勾股</button>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '勾股面积与直角三角形三角比' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const { a, b } = state;
    const c = Math.hypot(a, b);
    const scale = Math.min(20, 96 / Math.max(a, b, 3.5));

    // 直角顶点在 (ox, oy)
    const ox = 118;
    const oy = 148;
    const px = ox + b * scale;
    const py = oy - a * scale;

    // 边 a 的正方形（左侧）
    grp.appendChild(mk('rect', {
      x: ox - a * scale, y: py, width: a * scale, height: a * scale, rx: 3,
      fill: 'color-mix(in srgb, var(--primary) 18%, transparent)', stroke: 'var(--primary)', 'stroke-width': 1.5
    }));
    grp.appendChild(mk('text', { x: ox - (a * scale) / 2, y: py + (a * scale) / 2 + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' }, `a²=${(a * a).toFixed(1).replace(/\.0$/, '')}`));

    // 边 b 的正方形（下方，按高度压缩适配视口）
    const bSqH = Math.min(54, b * scale);
    grp.appendChild(mk('rect', {
      x: ox, y: oy, width: b * scale, height: bSqH, rx: 3,
      fill: 'color-mix(in srgb, var(--ok-text) 18%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.5
    }));
    grp.appendChild(mk('text', { x: ox + (b * scale) / 2, y: oy + bSqH / 2 + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--ok-text)' }, `b²=${(b * b).toFixed(1).replace(/\.0$/, '')}`));

    // 直角三角形本体
    grp.appendChild(mk('polygon', {
      points: `${ox},${oy} ${px},${oy} ${ox},${py}`,
      fill: 'color-mix(in srgb, #D97706 16%, transparent)', stroke: 'var(--text)', 'stroke-width': 2
    }));
    // 直角符号
    grp.appendChild(mk('polyline', {
      points: `${ox + 10},${oy} ${ox + 10},${oy - 10} ${ox},${oy - 10}`,
      fill: 'none', stroke: 'var(--text)', 'stroke-width': 1.4
    }));

    // 斜边标注与 c² 胶囊
    const midX = (ox + px) / 2;
    const midY = (py + oy) / 2;
    grp.appendChild(mk('text', { x: midX + 26, y: midY - 12, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#B45309' }, `c=${c.toFixed(2).replace(/\.00$/, '')}`));
    grp.appendChild(mk('text', { x: midX + 34, y: midY + 4, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--text-muted)' }, `c²=${(a * a + b * b).toFixed(1).replace(/\.0$/, '')}`));
    grp.appendChild(mk('text', { x: px - 22, y: oy - 6, 'font-size': 11, 'font-weight': 700, fill: 'var(--err-text)' }, 'θ'));

    const deg = Math.round((Math.atan2(a, b) * 180) / Math.PI);
    readout.innerHTML = `${renderTex(`a^2 + b^2 = c^2 \\Rightarrow ${a.toFixed(1)}^2 + ${b.toFixed(1)}^2 = ${c.toFixed(2)}^2`, false)}<br>${renderTex(`\\theta \\approx ${deg}^\\circ,\\ \\sin\\theta=${(a / c).toFixed(2)},\\ \\cos\\theta=${(b / c).toFixed(2)},\\ \\tan\\theta=${(a / b).toFixed(2)}`, false)}`;

    const is345 = (Math.abs(a - 3) < 0.05 && Math.abs(b - 4) < 0.05) || (Math.abs(a - 4) < 0.05 && Math.abs(b - 3) < 0.05);
    if (user && is345 && !reached) {
      reached = true;
      onGoal();
    }
  };

  const sA = makeSlider('a', 1, 5, 0.5, state.a, 1, (v) => { state.a = v; draw(true); });
  const sB = makeSlider('b', 1, 5, 0.5, state.b, 1, (v) => { state.b = v; draw(true); });

  quickBar.querySelectorAll('[data-tri-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.triPreset;
      if (p === '30') { state.a = 2; state.b = 3.5; }
      else if (p === '45') { state.a = 3; state.b = 3; }
      else if (p === '60') { state.a = 3.5; state.b = 2; }
      else if (p === '345') { state.a = 3; state.b = 4; }
      sA.setValue(state.a);
      sB.setValue(state.b);
      draw(true);
    });
  });

  draw(false);
  box.append(quickBar, svg, readout, sA.row, sB.row);
}

/* ==================== 9. 幂运算与负指数阶梯 ==================== */
function mountPowerLadder(box, onGoal) {
  const W = 340;
  const H = 178;
  const state = { a: 2, n: 2 };
  let reached = false;

  const baseBar = document.createElement('div');
  baseBar.className = 'seg-pills';
  baseBar.style.marginBottom = '10px';
  baseBar.innerHTML = `
    <button type="button" class="seg-pill active" data-pow-a="2">底数 a = 2</button>
    <button type="button" class="seg-pill" data-pow-a="3">底数 a = 3</button>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '幂运算与负指数阶梯图' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const fmtVal = (a, n) => {
    if (n >= 0) return String(Math.pow(a, n));
    return `1/${Math.pow(a, -n)}`;
  };

  const draw = (user = false) => {
    grp.innerHTML = '';
    const { a, n } = state;
    const exps = [-3, -2, -1, 0, 1, 2, 3];
    const stepW = 44;
    const startX = 16;

    grp.appendChild(mk('text', { x: 16, y: 20, 'font-size': 11, 'font-weight': 700, fill: 'var(--err-text)' }, `← 往左退一格：÷${a}`));
    grp.appendChild(mk('text', { x: W - 16, y: 20, 'text-anchor': 'end', 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' }, `往右迈一格：×${a} →`));

    exps.forEach((e, i) => {
      const bx = startX + i * stepW;
      const bh = 28 + i * 11;
      const by = 136 - bh;
      const isCur = e === n;
      const col = e < 0 ? 'var(--err-text)' : e === 0 ? '#D97706' : 'var(--primary)';

      grp.appendChild(mk('rect', {
        x: bx, y: by, width: 38, height: bh, rx: 6,
        fill: isCur ? `color-mix(in srgb, ${col} 28%, transparent)` : 'var(--surface-muted)',
        stroke: isCur ? col : 'var(--border-strong)',
        'stroke-width': isCur ? 2.2 : 1.1
      }));
      grp.appendChild(mk('text', {
        x: bx + 19, y: by - 6, 'text-anchor': 'middle',
        'font-size': isCur ? 11.5 : 10, 'font-weight': isCur ? 700 : 600,
        fill: isCur ? col : 'var(--text-muted)'
      }, fmtVal(a, e)));
      grp.appendChild(mk('text', {
        x: bx + 19, y: 156, 'text-anchor': 'middle',
        'font-size': 11, 'font-weight': isCur ? 700 : 600,
        fill: isCur ? col : 'var(--text-muted)'
      }, `${a}^${e}`));
    });

    const texVal = n >= 0 ? String(Math.pow(a, n)) : `\\frac{1}{${a}^{${-n}}} = \\frac{1}{${Math.pow(a, -n)}}`;
    const note = n < 0 ? '负指数 = 取正次幂的倒数' : n === 0 ? '任何非零数的 0 次方 = 1' : '正整数次幂 = 连乘';
    readout.innerHTML = `${renderTex(`${a}^{${n}} = ${texVal}`, false)} · <strong>${note}</strong>`;

    if (user && n <= -2 && !reached) {
      reached = true;
      onGoal();
    }
  };

  baseBar.querySelectorAll('[data-pow-a]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.a = Number(btn.dataset.powA);
      baseBar.querySelectorAll('[data-pow-a]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(true);
    });
  });

  draw(false);
  box.append(
    baseBar,
    svg,
    readout,
    makeSlider('n', -3, 3, 1, state.n, 0, (v) => { state.n = v; draw(true); }).row
  );
}

/* ==================== 10. 判别式 Δ 与抛物线升降机 ==================== */
function mountDeltaElevator(box, onGoal) {
  const W = 340;
  const H = 212;
  const state = { c: -1.5 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '判别式与抛物线升降机图' });
  const X = (x) => ((x + 3) / 8) * (W - 30) + 15;
  const Y = (y) => ((6 - y) / 10) * (H - 24) + 12;

  for (let gx = -2; gx <= 4; gx++) svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  for (let gy = -3; gy <= 5; gy++) svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));

  const curve = mk('path', { fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  const rootsGrp = mk('g');
  const statusBadge = mk('text', { x: W - 16, y: 26, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700 });
  svg.append(curve, rootsGrp, statusBadge);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    rootsGrp.innerHTML = '';
    const { c } = state;
    const delta = +(4 - 4 * c).toFixed(2);

    let d = '';
    let pen = false;
    for (let i = 0; i <= 180; i++) {
      const x = -3 + (8 * i) / 180;
      const y = x * x - 2 * x + c;
      if (y >= -4.5 && y <= 6.8) {
        d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
        pen = true;
      } else {
        pen = false;
      }
    }
    curve.setAttribute('d', d);

    let statusText;
    let col;
    if (delta > 0.05) {
      const r1 = 1 - Math.sqrt(delta) / 2;
      const r2 = 1 + Math.sqrt(delta) / 2;
      [r1, r2].forEach((r) => {
        rootsGrp.appendChild(mk('circle', { cx: X(r), cy: Y(0), r: 6, fill: 'var(--err-text)', stroke: '#FFFFFF', 'stroke-width': 1.5 }));
      });
      statusText = 'Δ > 0：穿过 x 轴 2 个交点';
      col = 'var(--primary)';
    } else if (Math.abs(delta) <= 0.05) {
      rootsGrp.appendChild(mk('circle', { cx: X(1), cy: Y(0), r: 7, fill: 'var(--ok-text)', stroke: '#FFFFFF', 'stroke-width': 2 }));
      statusText = 'Δ = 0：刚好轻触 1 个重根！';
      col = 'var(--ok-text)';
    } else {
      statusText = 'Δ < 0：悬空离开，0 个实根';
      col = 'var(--err-text)';
    }
    statusBadge.textContent = statusText;
    statusBadge.setAttribute('fill', col);

    const cTxt = c === 0 ? '' : ` ${fmtSigned(c)}`;
    readout.innerHTML = `${renderTex(`y = x^2 - 2x${cTxt}`, false)} · ${renderTex(`\\Delta = ${delta}`, false)}`;

    if (user && Math.abs(delta) <= 0.05 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('c', -2.5, 3.5, 0.5, state.c, 1, (v) => { state.c = v; draw(true); }).row
  );
}

/* ==================== 11. 反比例函数 k 的等面积矩形 ==================== */
function mountInverseRect(box, onGoal) {
  const W = 340;
  const H = 212;
  const state = { k: 6, x: 2 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '反比例函数等面积矩形图' });
  const X = (x) => (x / 7.5) * (W - 42) + 26;
  const Y = (y) => ((7.5 - y) / 7.5) * (H - 32) + 14;

  for (let g = 1; g <= 7; g++) {
    svg.appendChild(mk('line', { x1: X(g), y1: 12, x2: X(g), y2: Y(0), class: 'plot-grid' }));
    svg.appendChild(mk('line', { x1: X(0), y1: Y(g), x2: W - 14, y2: Y(g), class: 'plot-grid' }));
  }
  svg.appendChild(mk('line', { x1: X(0), y1: Y(0), x2: W - 12, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: Y(0), class: 'plot-axis' }));

  const rectEl = mk('rect', { fill: 'color-mix(in srgb, var(--ok-text) 22%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 2, rx: 3 });
  const curve = mk('path', { fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  const pt = mk('circle', { r: 6.5, fill: 'var(--primary)', stroke: '#FFFFFF', 'stroke-width': 2 });
  const areaLbl = mk('text', { 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: 'var(--ok-text)' });
  const ptLbl = mk('text', { 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' });
  svg.append(rectEl, curve, pt, areaLbl, ptLbl);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    const { k, x } = state;
    const y = k / x;

    let d = '';
    let pen = false;
    for (let i = 1; i <= 160; i++) {
      const gx = 0.25 + (7.0 * i) / 160;
      const gy = k / gx;
      if (gy <= 7.4) {
        d += `${pen ? 'L' : 'M'}${X(gx).toFixed(1)},${Y(gy).toFixed(1)}`;
        pen = true;
      } else {
        pen = false;
      }
    }
    curve.setAttribute('d', d);

    const px = X(x);
    const py = Y(Math.min(7.3, y));
    const ox = X(0);
    const oy = Y(0);
    rectEl.setAttribute('x', ox);
    rectEl.setAttribute('y', py);
    rectEl.setAttribute('width', Math.max(2, px - ox));
    rectEl.setAttribute('height', Math.max(2, oy - py));

    pt.setAttribute('cx', px);
    pt.setAttribute('cy', py);
    ptLbl.setAttribute('x', Math.min(W - 68, px + 8));
    ptLbl.setAttribute('y', Math.max(22, py - 6));
    ptLbl.textContent = `P(${x.toFixed(1)}, ${y.toFixed(2)})`;

    areaLbl.setAttribute('x', (ox + px) / 2);
    areaLbl.setAttribute('y', (oy + py) / 2 + 5);
    areaLbl.textContent = `面积 = ${k}`;

    readout.innerHTML = `${renderTex(`y = \\frac{${k}}{x}`, false)} · 矩形面积 ${renderTex(`${x.toFixed(1)} \\times ${y.toFixed(2)} = ${k}`, false)}（<strong>恒定不变</strong>）`;

    if (user && x >= 5 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('x', 1, 6.5, 0.5, state.x, 1, (v) => { state.x = v; draw(true); }).row,
    makeSlider('k', 2, 10, 2, state.k, 0, (v) => { state.k = v; draw(true); }).row
  );
}

/* ==================== 12. 二元一次方程组交点雷达 ==================== */
function mountLinearSystem(box, onGoal) {
  const W = 340;
  const H = 212;
  const state = { m: 1 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '二元一次方程组交点雷达图' });
  const X = (x) => ((x + 3) / 8) * (W - 30) + 15;
  const Y = (y) => ((6 - y) / 9) * (H - 22) + 11;

  for (let gx = -2; gx <= 4; gx++) svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  for (let gy = -2; gy <= 5; gy++) svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));

  // 固定蓝线 y = x + 1
  svg.appendChild(mk('line', { x1: X(-3), y1: Y(-2), x2: X(5), y2: Y(6), stroke: 'var(--primary)', 'stroke-width': 2.5 }));
  svg.appendChild(mk('text', { x: X(3.1), y: Y(4.6), 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' }, 'y = x + 1'));

  const redLine = mk('line', { stroke: 'var(--err-text)', 'stroke-width': 2.5 });
  const halo = mk('circle', { r: 12, fill: 'color-mix(in srgb, var(--ok-text) 22%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.5 });
  const hitDot = mk('circle', { r: 5.5, fill: 'var(--ok-text)', stroke: '#FFFFFF', 'stroke-width': 1.8 });
  const hitLbl = mk('text', { 'font-size': 12, 'font-weight': 700, fill: 'var(--ok-text)' });
  svg.append(redLine, halo, hitDot, hitLbl);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    const { m } = state;
    redLine.setAttribute('x1', X(-3));
    redLine.setAttribute('y1', Y(3 + m));
    redLine.setAttribute('x2', X(5));
    redLine.setAttribute('y2', Y(-5 + m));

    const ix = (m - 1) / 2;
    const iy = ix + 1;
    halo.setAttribute('cx', X(ix));
    halo.setAttribute('cy', Y(iy));
    hitDot.setAttribute('cx', X(ix));
    hitDot.setAttribute('cy', Y(iy));
    hitLbl.setAttribute('x', Math.min(W - 76, X(ix) + 14));
    hitLbl.setAttribute('y', Math.max(24, Y(iy) - 8));
    hitLbl.textContent = `(${ix.toFixed(1)}, ${iy.toFixed(1)})`;

    const mTxt = m === 0 ? '' : ` ${fmtSigned(m)}`;
    readout.innerHTML = `${renderTex(`\\begin{cases} y = x + 1 \\\\ y = -x${mTxt} \\end{cases}`, false)} → 解为 ${renderTex(`x=${ix.toFixed(1)},\\ y=${iy.toFixed(1)}`, false)}`;

    if (user && Math.abs(ix - 2) < 0.05 && Math.abs(iy - 3) < 0.05 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('m', -1, 6, 1, state.m, 0, (v) => { state.m = v; draw(true); }).row
  );
}

/* ==================== 13. 圆心角与圆周角 2 倍关系 ==================== */
function mountCircleAngle(box, onGoal) {
  const W = 340;
  const H = 224;
  const cx = 170;
  const cy = 114;
  const R = 84;
  const state = { alpha: 100, pDeg: 90 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '圆心角与圆周角 2 倍关系图' });
  svg.appendChild(mk('circle', { cx, cy, r: R, fill: 'none', stroke: 'var(--border-strong)', 'stroke-width': 2 }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const ptOnCircle = (deg) => {
    const rad = (deg * Math.PI) / 180;
    return [cx + R * Math.cos(rad), cy - R * Math.sin(rad)];
  };

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const { alpha, pDeg } = state;
    const aDeg = 270 - alpha / 2;
    const bDeg = 270 + alpha / 2;
    const [ax, ay] = ptOnCircle(aDeg);
    const [bx, by] = ptOnCircle(bDeg);
    const [px, py] = ptOnCircle(pDeg);

    // 底部高亮弧 AB
    dyn.appendChild(mk('path', {
      d: `M${ax.toFixed(1)},${ay.toFixed(1)} A${R},${R} 0 0,0 ${bx.toFixed(1)},${by.toFixed(1)}`,
      fill: 'none', stroke: '#D97706', 'stroke-width': 4, 'stroke-linecap': 'round'
    }));

    // 圆心角扇形与边 OA, OB
    dyn.appendChild(mk('polygon', {
      points: `${cx},${cy} ${ax},${ay} ${bx},${by}`,
      fill: 'color-mix(in srgb, #D97706 16%, transparent)', stroke: '#D97706', 'stroke-width': 1.8
    }));

    // 圆周角边 PA, PB
    dyn.appendChild(mk('polyline', {
      points: `${ax},${ay} ${px},${py} ${bx},${by}`,
      fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.4, 'stroke-linejoin': 'round'
    }));

    // 关键点与标签
    dyn.appendChild(mk('circle', { cx, cy, r: 4.5, fill: '#D97706' }));
    dyn.appendChild(mk('circle', { cx: ax, cy: ay, r: 5, fill: '#D97706' }));
    dyn.appendChild(mk('circle', { cx: bx, cy: by, r: 5, fill: '#D97706' }));
    dyn.appendChild(mk('circle', { cx: px, cy: py, r: 6.5, fill: 'var(--primary)', stroke: '#FFFFFF', 'stroke-width': 2 }));

    dyn.appendChild(mk('text', { x: cx, y: cy + 22, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#B45309' }, `圆心角 ${alpha}°`));
    dyn.appendChild(mk('text', { x: px, y: py - 12, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: 'var(--primary)' }, `P (${(alpha / 2).toFixed(0)}°)`));
    dyn.appendChild(mk('text', { x: ax - 14, y: ay + 12, 'font-size': 11, 'font-weight': 700, fill: 'var(--text-muted)' }, 'A'));
    dyn.appendChild(mk('text', { x: bx + 8, y: by + 12, 'font-size': 11, 'font-weight': 700, fill: 'var(--text-muted)' }, 'B'));

    readout.innerHTML = `<span style="color:#B45309;">${renderTex(`\\angle AOB = ${alpha}^\\circ`, false)}</span> &nbsp;·&nbsp; <span style="color:var(--primary);">${renderTex(`\\angle APB = ${(alpha / 2).toFixed(0)}^\\circ`, false)}</span>（<strong>恒为一半</strong>）`;

    if (user && Math.abs(pDeg - 90) >= 35 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('\\theta_P', 25, 155, 5, state.pDeg, 0, (v) => { state.pDeg = v; draw(true); }).row,
    makeSlider('\\alpha', 60, 180, 10, state.alpha, 0, (v) => { state.alpha = v; draw(true); }).row
  );
}

/* ==================== 14. 相似三角形与面积平方倍 ==================== */
function mountSimilarScale(box, onGoal) {
  const W = 340;
  const H = 204;
  const state = { k: 1 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '相似三角形缩放与面积平方倍图' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const { k } = state;
    const baseY = 172;
    const unitW = 42;
    const unitH = 40;

    // 左侧基准三角形（k=1）
    const lx = 26;
    grp.appendChild(mk('polygon', {
      points: `${lx},${baseY} ${lx + unitW},${baseY} ${lx + unitW / 2},${baseY - unitH}`,
      fill: 'color-mix(in srgb, var(--primary) 24%, transparent)', stroke: 'var(--primary)', 'stroke-width': 2
    }));
    grp.appendChild(mk('text', { x: lx + unitW / 2, y: baseY + 18, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--primary)' }, '原图 (1 块)'));

    grp.appendChild(mk('text', { x: 108, y: 122, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: 'var(--text-muted)' }, `×${k.toFixed(1)} →`));

    // 右侧放大后的相似三角形
    const rx = 154;
    const rw = unitW * k;
    const rh = unitH * k;
    const topX = rx + rw / 2;
    const topY = baseY - rh;

    grp.appendChild(mk('polygon', {
      points: `${rx},${baseY} ${rx + rw},${baseY} ${topX},${topY}`,
      fill: 'color-mix(in srgb, var(--ok-text) 20%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 2
    }));

    // 若 k 为整数 2 或 3，画出内部全等小三角形网格，让 k² 块肉眼可数！
    const nInt = Math.round(k);
    if (Math.abs(k - nInt) < 0.01 && nInt >= 2) {
      for (let r = 1; r < nInt; r++) {
        const t = r / nInt;
        // 水平线
        const y = topY + rh * t;
        const xL = topX - (rw / 2) * t;
        const xR = topX + (rw / 2) * t;
        grp.appendChild(mk('line', { x1: xL, y1: y, x2: xR, y2: y, stroke: 'var(--ok-text)', 'stroke-width': 1.2, 'stroke-dasharray': '3 2' }));
        // 左斜线与右斜线
        const bx = rx + (rw * r) / nInt;
        grp.appendChild(mk('line', { x1: bx, y1: baseY, x2: topX + (rw / 2) * (r / nInt), y2: topY + rh * (r / nInt), stroke: 'var(--ok-text)', 'stroke-width': 1.2, 'stroke-dasharray': '3 2' }));
        grp.appendChild(mk('line', { x1: bx, y1: baseY, x2: topX - (rw / 2) * ((nInt - r) / nInt), y2: topY + rh * ((nInt - r) / nInt), stroke: 'var(--ok-text)', 'stroke-width': 1.2, 'stroke-dasharray': '3 2' }));
      }
    }

    const areaMul = +(k * k).toFixed(2);
    grp.appendChild(mk('text', { x: topX, y: baseY + 18, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--ok-text)' }, `边长 ${k.toFixed(1)} 倍 · 面积 ${areaMul} 块`));

    readout.innerHTML = `相似比 ${renderTex(`k = ${k.toFixed(1)}`, false)} → 面积放大 ${renderTex(`k^2 = ${areaMul}`, false)} 倍`;

    if (user && (Math.abs(k - 2) < 0.05 || Math.abs(k - 3) < 0.05) && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('k', 1, 3, 0.5, state.k, 1, (v) => { state.k = v; draw(true); }).row
  );
}

const JUNIOR_LABS = {
  jr_abs_distance: mountAbsDistance,
  jr_ineq_mirror: mountIneqMirror,
  jr_mul_area: mountMulArea,
  jr_cross_rect: mountCrossRect,
  jr_complete_sq: mountCompleteSq,
  jr_line_stairs: mountLineStairs,
  jr_vieta_roots: mountVietaRoots,
  jr_pythagoras_trig: mountPythagorasTrig,
  jr_power_ladder: mountPowerLadder,
  jr_delta_elevator: mountDeltaElevator,
  jr_inverse_rect: mountInverseRect,
  jr_linear_system: mountLinearSystem,
  jr_circle_angle: mountCircleAngle,
  jr_similar_scale: mountSimilarScale
};

export function mountJuniorLab(container, preset, onGoalReached = () => {}) {
  if (!container || !JUNIOR_LABS[preset]) return;
  container.innerHTML = '';
  JUNIOR_LABS[preset](container, onGoalReached);
}
