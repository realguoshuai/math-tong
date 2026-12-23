/**
 * 高中核心数形互动实验室引擎（v1.6.0：独立模块，高一必修一/二共 8 个核心 SVG 实验）
 * 复用统一设计系统变量，完美适配浅色/深色护眼主题与达标检测回调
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

/* ==================== 1. 集合韦恩图点击涂色实验室 ==================== */
function mountVennOps(box, onGoal) {
  const W = 340;
  const H = 208;
  const cxA = 132;
  const cxB = 208;
  const cy = 108;
  const R = 64;

  // 两圆交点坐标（精确几何计算，用于拼出 3 块互不重叠的可点击区域路径）
  const dx = (cxB - cxA) / 2; // 38
  const dy = Math.sqrt(R * R - dx * dx); // ~51.5
  const ix = (cxA + cxB) / 2; // 170
  const iyTop = +(cy - dy).toFixed(2);
  const iyBot = +(cy + dy).toFixed(2);

  const pathOnlyA = `M${ix},${iyTop} A${R},${R} 0 1,0 ${ix},${iyBot} A${R},${R} 0 0,1 ${ix},${iyTop} Z`;
  const pathInter = `M${ix},${iyTop} A${R},${R} 0 0,1 ${ix},${iyBot} A${R},${R} 0 0,1 ${ix},${iyTop} Z`;
  const pathOnlyB = `M${ix},${iyTop} A${R},${R} 0 1,1 ${ix},${iyBot} A${R},${R} 0 0,0 ${ix},${iyTop} Z`;

  const REGIONS = {
    onlyA: { elems: [1, 2], label: '仅A' },
    inter: { elems: [3, 4], label: 'A∩B' },
    onlyB: { elems: [5, 6], label: '仅B' },
    out: { elems: [7, 8], label: '圆外' }
  };

  const TASKS = {
    inter: { name: '交集 A∩B', tex: 'A \\cap B', target: ['inter'] },
    union: { name: '并集 A∪B', tex: 'A \\cup B', target: ['onlyA', 'inter', 'onlyB'] },
    compA: { name: '补集 ∁_U A', tex: '\\complement_U A', target: ['onlyB', 'out'] }
  };

  const state = {
    task: 'inter',
    selected: new Set(),
    doneInter: false,
    doneCompA: false,
    goalFired: false
  };

  const taskBar = document.createElement('div');
  taskBar.className = 'seg-pills';
  taskBar.style.marginBottom = '10px';
  taskBar.innerHTML = `
    <button type="button" class="seg-pill active" data-venn-task="inter">任务：A ∩ B</button>
    <button type="button" class="seg-pill" data-venn-task="union">练习：A ∪ B</button>
    <button type="button" class="seg-pill" data-venn-task="compA">任务：∁_U A</button>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '集合韦恩图交互涂色实验' });

  // 背景全集 U（可点击区域：圆外 out）
  const outRect = mk('rect', {
    x: 12, y: 12, width: W - 24, height: H - 24, rx: 14,
    'data-region': 'out', style: 'cursor:pointer;', 'stroke-width': 1.6
  });
  const regOnlyA = mk('path', { d: pathOnlyA, 'data-region': 'onlyA', style: 'cursor:pointer;' });
  const regOnlyB = mk('path', { d: pathOnlyB, 'data-region': 'onlyB', style: 'cursor:pointer;' });
  const regInter = mk('path', { d: pathInter, 'data-region': 'inter', style: 'cursor:pointer;' });

  // 两圆外描边（pointer-events: none 确保点击穿透到区域）
  const ringA = mk('circle', { cx: cxA, cy, r: R, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.2, 'pointer-events': 'none' });
  const ringB = mk('circle', { cx: cxB, cy, r: R, fill: 'none', stroke: '#D97706', 'stroke-width': 2.2, 'pointer-events': 'none' });

  svg.append(outRect, regOnlyA, regOnlyB, regInter, ringA, ringB);

  const staticLabels = [
    { x: 24, y: 31, t: '全集 U', c: 'var(--text-muted)', s: 11.5, w: 700 },
    { x: 98, y: 36, t: '集合 A', c: 'var(--primary)', s: 12, w: 700 },
    { x: 242, y: 36, t: '集合 B', c: '#B45309', s: 12, w: 700 },
    { x: 102, y: 112, t: '1, 2', c: 'var(--text)', s: 14, w: 700 },
    { x: 170, y: 112, t: '3, 4', c: 'var(--text)', s: 14, w: 700 },
    { x: 238, y: 112, t: '5, 6', c: 'var(--text)', s: 14, w: 700 },
    { x: 288, y: 178, t: '圆外 7, 8', c: 'var(--text-muted)', s: 11.5, w: 700 }
  ];
  staticLabels.forEach((lb) => {
    svg.appendChild(mk('text', {
      x: lb.x, y: lb.y, 'text-anchor': lb.x < 40 ? 'start' : 'middle',
      'font-size': lb.s, 'font-weight': lb.w, fill: lb.c, 'pointer-events': 'none'
    }, lb.t));
  });

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const regionEls = { out: outRect, onlyA: regOnlyA, inter: regInter, onlyB: regOnlyB };

  const draw = (user = false) => {
    const taskCfg = TASKS[state.task];
    const targetSet = new Set(taskCfg.target);
    const isMatch = state.selected.size === targetSet.size && [...targetSet].every((k) => state.selected.has(k));

    Object.entries(regionEls).forEach(([key, el]) => {
      const picked = state.selected.has(key);
      if (key === 'out') {
        el.setAttribute('fill', picked ? 'color-mix(in srgb, var(--ok-text) 22%, transparent)' : 'var(--surface-muted)');
        el.setAttribute('stroke', picked ? 'var(--ok-text)' : 'var(--border-strong)');
      } else {
        el.setAttribute('fill', picked ? 'color-mix(in srgb, var(--ok-text) 30%, transparent)' : 'var(--surface)');
      }
    });

    const elems = [];
    state.selected.forEach((k) => elems.push(...REGIONS[k].elems));
    elems.sort((a, b) => a - b);
    const setStr = elems.length ? `\\{${elems.join(', ')}\\}` : '\\varnothing';

    if (user && isMatch) {
      if (state.task === 'inter' && !state.doneInter) {
        state.doneInter = true;
        sfx.correct();
      } else if (state.task === 'compA' && !state.doneCompA) {
        state.doneCompA = true;
        sfx.correct();
      } else {
        sfx.correct();
      }
    }

    const progStr = `进度：交集 ${state.doneInter ? '✓' : '待点'} · 补集 ${state.doneCompA ? '✓' : '待点'}`;
    readout.innerHTML = isMatch
      ? `<strong style="color:var(--ok-text);">涂对啦！</strong> ${renderTex(`${taskCfg.tex} = ${setStr}`, false)}<br><span class="section-hint">${progStr}</span>`
      : `当前已点亮：${renderTex(setStr, false)}（请点击区域凑出 ${renderTex(taskCfg.tex, false)}）<br><span class="section-hint">${progStr}</span>`;

    if (user && state.doneInter && state.doneCompA && !state.goalFired) {
      state.goalFired = true;
      onGoal();
    }
  };

  Object.entries(regionEls).forEach(([key, el]) => {
    el.addEventListener('click', () => {
      sfx.tap();
      if (state.selected.has(key)) state.selected.delete(key);
      else state.selected.add(key);
      draw(true);
    });
  });

  taskBar.querySelectorAll('[data-venn-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      state.task = btn.dataset.vennTask;
      state.selected.clear();
      taskBar.querySelectorAll('[data-venn-task]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(false);
    });
  });

  draw(false);
  box.append(taskBar, svg, readout);
}

/* ==================== 2. 一元二次不等式草图机 ==================== */
function mountQuadIneq(box, onGoal) {
  const W = 340;
  const H = 208;
  const state = { signA: 1, cmp: 'gt', x1: -1, x2: 2 };
  let reached = false;

  const ctrlBar = document.createElement('div');
  ctrlBar.className = 'btn-row';
  ctrlBar.style.marginBottom = '10px';
  ctrlBar.innerHTML = `
    <div class="seg-pills">
      <button type="button" class="seg-pill active" data-qi-a="1">开口向上 a&gt;0</button>
      <button type="button" class="seg-pill" data-qi-a="-1">开口向下 a&lt;0</button>
    </div>
    <div class="seg-pills" style="flex:0 0 118px;">
      <button type="button" class="seg-pill active" data-qi-cmp="gt">&gt; 0</button>
      <button type="button" class="seg-pill" data-qi-cmp="lt">&lt; 0</button>
    </div>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '一元二次不等式草图与解集带' });
  const X = (x) => ((x + 4.5) / 9) * (W - 28) + 14;
  const Y = (y) => ((5.5 - y) / 11) * (H - 22) + 11;

  for (let gx = -4; gx <= 4; gx++) svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  for (let gy = -4; gy <= 4; gy += 2) svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const { signA, cmp, x1, x2 } = state;
    const rL = Math.min(x1, x2);
    const rR = Math.max(x1, x2);
    const equalRoots = Math.abs(rR - rL) < 0.05;

    // 决定解集是「取两边」还是「夹中间」
    // a>0 & >0 => 两边；a>0 & <0 => 中间；a<0 & >0 => 中间；a<0 & <0 => 两边
    const isBetween = (signA > 0 && cmp === 'lt') || (signA < 0 && cmp === 'gt');

    // 在 x 轴画绿色解集高亮带
    if (!equalRoots) {
      if (isBetween) {
        dyn.appendChild(mk('rect', {
          x: X(rL), y: Y(0) - 6, width: X(rR) - X(rL), height: 12, rx: 6,
          fill: 'color-mix(in srgb, var(--ok-text) 32%, transparent)', stroke: 'var(--ok-text)', 'stroke-width': 1.4
        }));
      } else {
        dyn.appendChild(mk('rect', {
          x: 14, y: Y(0) - 6, width: Math.max(2, X(rL) - 14), height: 12, rx: 4,
          fill: 'color-mix(in srgb, var(--ok-text) 32%, transparent)'
        }));
        dyn.appendChild(mk('rect', {
          x: X(rR), y: Y(0) - 6, width: Math.max(2, W - 14 - X(rR)), height: 12, rx: 4,
          fill: 'color-mix(in srgb, var(--ok-text) 32%, transparent)'
        }));
      }
    } else if (!isBetween) {
      // 重根且求同侧非零解集 => x != rL
      dyn.appendChild(mk('rect', {
        x: 14, y: Y(0) - 5, width: W - 28, height: 10, rx: 4,
        fill: 'color-mix(in srgb, var(--ok-text) 24%, transparent)'
      }));
    }

    // 绘制抛物线本体（满足条件段落高亮绿，不满足用浅蓝）
    let dAll = '';
    let dOk = '';
    let penAll = false;
    let penOk = false;
    for (let i = 0; i <= 180; i++) {
      const x = -4.5 + (9 * i) / 180;
      const y = signA * 0.7 * (x - rL) * (x - rR);
      const inBox = y >= -6.2 && y <= 6.2;
      const satisfies = cmp === 'gt' ? y > 0.01 : y < -0.01;
      if (inBox) {
        dAll += `${penAll ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
        penAll = true;
      } else {
        penAll = false;
      }
      if (inBox && satisfies) {
        dOk += `${penOk ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
        penOk = true;
      } else {
        penOk = false;
      }
    }
    dyn.appendChild(mk('path', { d: dAll, fill: 'none', stroke: 'var(--plot-muted)', 'stroke-width': 2 }));
    dyn.appendChild(mk('path', { d: dOk, fill: 'none', stroke: 'var(--ok-text)', 'stroke-width': 3.2, 'stroke-linecap': 'round' }));

    // 空心端点圆圈（严格 > 或 < 不含端点）
    [rL, rR].forEach((r) => {
      dyn.appendChild(mk('circle', { cx: X(r), cy: Y(0), r: 5.5, fill: 'var(--surface)', stroke: 'var(--ok-text)', 'stroke-width': 2.2 }));
    });

    let solTex;
    let patternLabel;
    if (equalRoots) {
      solTex = isBetween ? '\\varnothing' : `\\{x \\mid x \\ne ${rL.toFixed(1)}\\}`;
      patternLabel = isBetween ? '无解（重根压线）' : '除重根外全实数';
    } else if (isBetween) {
      solTex = `(${rL.toFixed(1)},\\ ${rR.toFixed(1)})`;
      patternLabel = '夹在两根中间';
    } else {
      solTex = `(-\\infty,\\ ${rL.toFixed(1)}) \\cup (${rR.toFixed(1)},\\ +\\infty)`;
      patternLabel = '取两根两边';
    }

    const head = signA > 0 ? 'a>0' : 'a<0';
    const sym = cmp === 'gt' ? '>0' : '<0';
    readout.innerHTML = `${renderTex(`${head},\\ y ${sym}`, false)} → <strong style="color:var(--ok-text);">${patternLabel}</strong><br>解集：${renderTex(solTex, false)}`;

    if (user && signA < 0 && cmp === 'gt' && !equalRoots && !reached) {
      reached = true;
      onGoal();
    }
  };

  ctrlBar.querySelectorAll('[data-qi-a]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      state.signA = Number(btn.dataset.qiA);
      ctrlBar.querySelectorAll('[data-qi-a]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(true);
    });
  });

  ctrlBar.querySelectorAll('[data-qi-cmp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      state.cmp = btn.dataset.qiCmp;
      ctrlBar.querySelectorAll('[data-qi-cmp]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(true);
    });
  });

  draw(false);
  box.append(
    ctrlBar,
    svg,
    readout,
    makeSlider('x_1', -3, 3, 0.5, state.x1, 1, (v) => { state.x1 = v; draw(true); }).row,
    makeSlider('x_2', -3, 3, 0.5, state.x2, 1, (v) => { state.x2 = v; draw(true); }).row
  );
}

/* ==================== 3. 基本不等式矩形面积拔河 ==================== */
function mountAmGmRect(box, onGoal) {
  const W = 340;
  const H = 204;
  const SUM = 8; // a + b = 8, 最大面积 = 16
  const state = { a: 1.5 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '基本不等式矩形面积拔河图' });
  const grp = mk('g');
  svg.appendChild(grp);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    grp.innerHTML = '';
    const a = state.a;
    const b = +(SUM - a).toFixed(1);
    const area = +(a * b).toFixed(2);
    const isPeak = Math.abs(a - 4) < 0.05;
    const col = isPeak ? 'var(--ok-text)' : 'var(--primary)';

    // 左侧：动态长方形（居中在 115, 108）
    const scale = 20;
    const rw = a * scale;
    const rh = b * scale;
    const rx = 115 - rw / 2;
    const ry = 108 - rh / 2;

    grp.appendChild(mk('rect', {
      x: rx, y: ry, width: rw, height: rh, rx: 5,
      fill: `color-mix(in srgb, ${col} 22%, transparent)`,
      stroke: col, 'stroke-width': 2.2
    }));
    grp.appendChild(mk('text', { x: 115, y: ry - 7, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: col }, `a = ${a.toFixed(1)}`));
    grp.appendChild(mk('text', { x: rx - 7, y: 112, 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': 700, fill: 'var(--text-muted)' }, `b=${b.toFixed(1)}`));
    if (rw >= 34 && rh >= 24) {
      grp.appendChild(mk('text', { x: 115, y: 113, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: col }, `${area}`));
    }

    // 右侧：面积冲顶仪（x = 248..292, y = 34..174, 高度 140 对应 0..16）
    const gx = 248;
    const gw = 44;
    const gTop = 34;
    const gH = 140;
    const fillH = (area / 16) * gH;

    grp.appendChild(mk('rect', { x: gx, y: gTop, width: gw, height: gH, rx: 10, fill: 'var(--surface-muted)', stroke: 'var(--border-strong)', 'stroke-width': 1.2 }));
    grp.appendChild(mk('rect', { x: gx, y: gTop + gH - fillH, width: gw, height: fillH, rx: 10, fill: col }));
    grp.appendChild(mk('line', { x1: gx - 12, y1: gTop, x2: gx + gw + 12, y2: gTop, stroke: '#D97706', 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }));
    grp.appendChild(mk('text', { x: gx + gw / 2, y: gTop - 10, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#B45309' }, '上限 16'));
    grp.appendChild(mk('text', { x: gx + gw / 2, y: gTop + gH + 17, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: col }, `面积 ${area}`));

    readout.innerHTML = `${renderTex(`a+b=8,\\quad ab = ${area} \\le \\left(\\frac{8}{2}\\right)^2 = 16`, false)}${isPeak ? ' · <strong style="color:var(--ok-text);">正方形触顶！</strong>' : ''}`;

    if (user && isPeak && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('a', 1, 7, 0.5, state.a, 1, (v) => { state.a = v; draw(true); }).row
  );
}

/* ==================== 4. 函数奇偶性与镜像折纸 ==================== */
function mountParityFold(box, onGoal) {
  const W = 340;
  const H = 212;
  const state = { parity: 'even', x: 1.5 };
  let reached = false;

  const modeBar = document.createElement('div');
  modeBar.className = 'seg-pills';
  modeBar.style.marginBottom = '10px';
  modeBar.innerHTML = `
    <button type="button" class="seg-pill active" data-pf-mode="even">偶函数（沿 y 轴对折）</button>
    <button type="button" class="seg-pill" data-pf-mode="odd">奇函数（绕原点 180°）</button>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '函数奇偶性镜像对称实验' });
  const X = (x) => ((x + 3.2) / 6.4) * (W - 28) + 14;
  const Y = (y) => ((5 - y) / 10) * (H - 22) + 11;

  for (let gx = -3; gx <= 3; gx++) svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  for (let gy = -4; gy <= 4; gy += 2) svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const fn = (parity, x) => (parity === 'even' ? x * x - 2 : (x * x * x) / 3 - x);

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const { parity, x } = state;
    const isEven = parity === 'even';

    // 对称基准高亮：偶函数标 y 轴，奇函数标原点
    if (isEven) {
      dyn.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, stroke: '#8B5CF6', 'stroke-width': 2.2, 'stroke-dasharray': '5 3' }));
    } else {
      dyn.appendChild(mk('circle', { cx: X(0), cy: Y(0), r: 8, fill: 'color-mix(in srgb, #8B5CF6 24%, transparent)', stroke: '#8B5CF6', 'stroke-width': 1.8 }));
    }

    // 绘制函数曲线
    let d = '';
    let pen = false;
    for (let i = 0; i <= 180; i++) {
      const gx = -3.1 + (6.2 * i) / 180;
      const gy = fn(parity, gx);
      if (gy >= -5.2 && gy <= 5.2) {
        d += `${pen ? 'L' : 'M'}${X(gx).toFixed(1)},${Y(gy).toFixed(1)}`;
        pen = true;
      } else {
        pen = false;
      }
    }
    dyn.appendChild(mk('path', { d, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));

    const yR = fn(parity, x);
    const yL = fn(parity, -x);

    // 连接左右两个对称点
    dyn.appendChild(mk('line', {
      x1: X(-x), y1: Y(yL), x2: X(x), y2: Y(yR),
      stroke: 'var(--err-text)', 'stroke-width': 1.8, 'stroke-dasharray': '4 3'
    }));
    dyn.appendChild(mk('circle', { cx: X(x), cy: Y(yR), r: 6.5, fill: 'var(--ok-text)', stroke: '#FFFFFF', 'stroke-width': 1.8 }));
    dyn.appendChild(mk('circle', { cx: X(-x), cy: Y(yL), r: 6.5, fill: 'var(--err-text)', stroke: '#FFFFFF', 'stroke-width': 1.8 }));

    dyn.appendChild(mk('text', { x: Math.min(W - 62, X(x) + 8), y: Y(yR) - 6, 'font-size': 11, 'font-weight': 700, fill: 'var(--ok-text)' }, `(${x.toFixed(1)}, ${yR.toFixed(2)})`));
    dyn.appendChild(mk('text', { x: Math.max(16, X(-x) - 68), y: Y(yL) - 6, 'font-size': 11, 'font-weight': 700, fill: 'var(--err-text)' }, `(${(-x).toFixed(1)}, ${yL.toFixed(2)})`));

    const ruleTex = isEven
      ? `f(-${x.toFixed(1)}) = f(${x.toFixed(1)}) = ${yR.toFixed(2)}`
      : `f(-${x.toFixed(1)}) = ${yL.toFixed(2)} = -f(${x.toFixed(1)})`;
    readout.innerHTML = `${renderTex(ruleTex, false)}<br><strong>${isEven ? '左右高度相等（关于 y 轴对称）' : '连线必过原点（高度互为相反数）'}</strong>`;

    if (user && !isEven && x >= 2.0 && !reached) {
      reached = true;
      onGoal();
    }
  };

  modeBar.querySelectorAll('[data-pf-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      state.parity = btn.dataset.pfMode;
      modeBar.querySelectorAll('[data-pf-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(true);
    });
  });

  draw(false);
  box.append(
    modeBar,
    svg,
    readout,
    makeSlider('x', 0.5, 2.5, 0.5, state.x, 1, (v) => { state.x = v; draw(true); }).row
  );
}

/* ==================== 5. 指对互化与对称镜像 ==================== */
function mountExpLogMirror(box, onGoal) {
  const W = 340;
  const H = 216;
  const state = { a: 2, x: 1.0 };
  let reached = false;

  const baseBar = document.createElement('div');
  baseBar.className = 'seg-pills';
  baseBar.style.marginBottom = '10px';
  baseBar.innerHTML = `
    <button type="button" class="seg-pill active" data-el-a="2">底数 a = 2（增）</button>
    <button type="button" class="seg-pill" data-el-a="0.5">底数 a = 0.5（减）</button>
  `;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '指数与对数关于 y=x 镜像对称图' });
  const X = (x) => ((x + 2.5) / 7.5) * (W - 28) + 14;
  const Y = (y) => ((5 - y) / 7.5) * (H - 22) + 11;

  for (let gx = -2; gx <= 4; gx++) svg.appendChild(mk('line', { x1: X(gx), y1: 10, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  for (let gy = -2; gy <= 4; gy++) svg.appendChild(mk('line', { x1: 14, y1: Y(gy), x2: W - 14, y2: Y(gy), class: 'plot-grid' }));
  svg.appendChild(mk('line', { x1: 14, y1: Y(0), x2: W - 14, y2: Y(0), class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: X(0), y1: 10, x2: X(0), y2: H - 10, class: 'plot-axis' }));
  // 45度镜子线 y = x
  svg.appendChild(mk('line', { x1: X(-2.3), y1: Y(-2.3), x2: X(4.8), y2: Y(4.8), stroke: 'var(--plot-muted)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
  svg.appendChild(mk('text', { x: X(3.6), y: Y(4.2), 'font-size': 10.5, 'font-weight': 700, fill: 'var(--text-muted)' }, '镜子 y=x'));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const { a, x } = state;

    let dExp = '';
    let dLog = '';
    let pE = false;
    let pL = false;
    for (let i = 0; i <= 180; i++) {
      const gx = -2.4 + (7.2 * i) / 180;
      const ye = Math.pow(a, gx);
      if (ye >= -2.4 && ye <= 5.2) {
        dExp += `${pE ? 'L' : 'M'}${X(gx).toFixed(1)},${Y(ye).toFixed(1)}`;
        pE = true;
      } else pE = false;

      if (gx > 0.05) {
        const yl = Math.log(gx) / Math.log(a);
        if (yl >= -2.4 && yl <= 5.2) {
          dLog += `${pL ? 'L' : 'M'}${X(gx).toFixed(1)},${Y(yl).toFixed(1)}`;
          pL = true;
        } else pL = false;
      }
    }
    dyn.appendChild(mk('path', { d: dExp, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
    dyn.appendChild(mk('path', { d: dLog, fill: 'none', stroke: '#D97706', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));

    // 永恒定点 (0,1) 与 (1,0)
    dyn.appendChild(mk('circle', { cx: X(0), cy: Y(1), r: 3.5, fill: 'var(--primary)' }));
    dyn.appendChild(mk('circle', { cx: X(1), cy: Y(0), r: 3.5, fill: '#D97706' }));

    // 对称动点 P(x, a^x) 与 Q(a^x, x)
    const yVal = Math.pow(a, x);
    if (yVal <= 4.9) {
      dyn.appendChild(mk('line', {
        x1: X(x), y1: Y(yVal), x2: X(yVal), y2: Y(x),
        stroke: 'var(--ok-text)', 'stroke-width': 1.6, 'stroke-dasharray': '3 3'
      }));
      dyn.appendChild(mk('circle', { cx: X(x), cy: Y(yVal), r: 6, fill: 'var(--primary)', stroke: '#FFFFFF', 'stroke-width': 1.8 }));
      dyn.appendChild(mk('circle', { cx: X(yVal), cy: Y(x), r: 6, fill: '#D97706', stroke: '#FFFFFF', 'stroke-width': 1.8 }));
      dyn.appendChild(mk('text', { x: Math.min(W - 64, X(x) + 8), y: Math.max(20, Y(yVal) - 6), 'font-size': 10.5, 'font-weight': 700, fill: 'var(--primary)' }, `(${x.toFixed(1)}, ${yVal.toFixed(2)})`));
      dyn.appendChild(mk('text', { x: Math.min(W - 64, X(yVal) + 8), y: Math.min(H - 12, Y(x) + 14), 'font-size': 10.5, 'font-weight': 700, fill: '#B45309' }, `(${yVal.toFixed(2)}, ${x.toFixed(1)})`));
    }

    const mono = a > 1 ? '双双单调递增' : '双双单调递减';
    readout.innerHTML = `${renderTex(`${a}^{${x.toFixed(1)}} = ${yVal.toFixed(2)} \\iff \\log_{${a}} ${yVal.toFixed(2)} = ${x.toFixed(1)}`, false)}<br><strong>${mono} · 过定点 (0,1) 与 (1,0)</strong>`;

    if (user && a < 1 && !reached) {
      reached = true;
      onGoal();
    }
  };

  baseBar.querySelectorAll('[data-el-a]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      state.a = Number(btn.dataset.elA);
      baseBar.querySelectorAll('[data-el-a]').forEach((b) => b.classList.toggle('active', b === btn));
      draw(false);
    });
  });

  draw(false);
  box.append(
    baseBar,
    svg,
    readout,
    makeSlider('x', -1.5, 2.0, 0.5, state.x, 1, (v) => { state.x = v; draw(true); }).row
  );
}

/* ==================== 6. 三角函数象限符号雷达 ==================== */
function mountTrigQuadrant(box, onGoal) {
  const W = 340;
  const H = 212;
  const cx = 122;
  const cy = 106;
  const R = 78;
  const state = { deg: 45 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '单位圆四象限三角符号雷达' });

  // 四象限淡底编号
  const quads = [
    { x: cx + 38, y: cy - 34, t: 'Ⅰ 全正' },
    { x: cx - 38, y: cy - 34, t: 'Ⅱ 正弦+' },
    { x: cx - 38, y: cy + 42, t: 'Ⅲ 正切+' },
    { x: cx + 38, y: cy + 42, t: 'Ⅳ 余弦+' }
  ];
  svg.appendChild(mk('circle', { cx, cy, r: R, fill: 'none', stroke: 'var(--border-strong)', 'stroke-width': 2 }));
  svg.appendChild(mk('line', { x1: 22, y1: cy, x2: 222, y2: cy, class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: cx, y1: 12, x2: cx, y2: 200, class: 'plot-axis' }));
  quads.forEach((q) => {
    svg.appendChild(mk('text', { x: q.x, y: q.y, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: 'var(--text-muted)', opacity: 0.72 }, q.t));
  });

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const rad = (state.deg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const t = Math.abs(c) < 0.01 ? Infinity : s / c;
    const px = cx + R * c;
    const py = cy - R * s;

    const quadIdx = state.deg < 90 ? 1 : state.deg < 180 ? 2 : state.deg < 270 ? 3 : 4;
    const quadNames = ['', '第一象限', '第二象限', '第三象限', '第四象限'];

    // 高亮 cos (水平) 和 sin (竖直)
    const cCol = c >= 0 ? 'var(--primary)' : 'var(--err-text)';
    const sCol = s >= 0 ? 'var(--ok-text)' : 'var(--err-text)';
    dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: px, y2: cy, stroke: cCol, 'stroke-width': 3.2 }));
    dyn.appendChild(mk('line', { x1: px, y1: cy, x2: px, y2: py, stroke: sCol, 'stroke-width': 3.2 }));
    dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: px, y2: py, stroke: 'var(--text)', 'stroke-width': 2 }));
    dyn.appendChild(mk('circle', { cx: px, cy: py, r: 6.5, fill: 'var(--primary)', stroke: '#FFFFFF', 'stroke-width': 2 }));

    // 右侧三盏符号状态灯
    const lights = [
      { y: 50, name: 'sin θ', val: s >= 0 ? '+ 正' : '- 负', pos: s >= 0 },
      { y: 102, name: 'cos θ', val: c >= 0 ? '+ 正' : '- 负', pos: c >= 0 },
      { y: 154, name: 'tan θ', val: !Number.isFinite(t) ? '无定义' : t >= 0 ? '+ 正' : '- 负', pos: Number.isFinite(t) && t >= 0 }
    ];
    lights.forEach((lg) => {
      const col = lg.pos ? 'var(--ok-text)' : 'var(--err-text)';
      dyn.appendChild(mk('rect', {
        x: 238, y: lg.y - 20, width: 88, height: 38, rx: 10,
        fill: `color-mix(in srgb, ${col} 14%, transparent)`,
        stroke: col, 'stroke-width': 1.4
      }));
      dyn.appendChild(mk('text', { x: 282, y: lg.y - 4, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--text-muted)' }, lg.name));
      dyn.appendChild(mk('text', { x: 282, y: lg.y + 12, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, fill: col }, lg.val));
    });

    const tStr = Number.isFinite(t) ? t.toFixed(2) : '\\text{无定义}';
    readout.innerHTML = `<strong>${quadNames[quadIdx]}</strong>（${renderTex(`\\theta = ${state.deg}^\\circ`, false)}）· ${renderTex(`\\sin=${s.toFixed(2)},\\ \\cos=${c.toFixed(2)},\\ \\tan=${tStr}`, false)}`;

    if (user && state.deg >= 190 && state.deg <= 260 && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('\\theta', 15, 345, 15, state.deg, 0, (v) => { state.deg = v; draw(true); }).row
  );
}

/* ==================== 7. 平面向量投影与垂直判据 ==================== */
function mountVectorDot(box, onGoal) {
  const W = 340;
  const H = 204;
  const state = { deg: 45, lenB: 2.0 };
  const lenA = 3.0;
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '平面向量投影与数量积实验' });
  const ox = 152;
  const oy = 148;
  const unit = 38;

  svg.appendChild(mk('line', { x1: 18, y1: oy, x2: W - 18, y2: oy, class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: ox, y1: 16, x2: ox, y2: H - 16, class: 'plot-axis' }));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const drawArrow = (parent, x1, y1, x2, y2, color, width = 3) => {
    parent.appendChild(mk('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': width, 'stroke-linecap': 'round' }));
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const sz = 9;
    const p1x = x2 - sz * Math.cos(ang - 0.42);
    const p1y = y2 - sz * Math.sin(ang - 0.42);
    const p2x = x2 - sz * Math.cos(ang + 0.42);
    const p2y = y2 - sz * Math.sin(ang + 0.42);
    parent.appendChild(mk('polygon', { points: `${x2},${y2} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}`, fill: color }));
  };

  const draw = (user = false) => {
    dyn.innerHTML = '';
    const rad = (state.deg * Math.PI) / 180;
    const bx = state.lenB * Math.cos(rad);
    const by = state.lenB * Math.sin(rad);
    const dot = +(lenA * bx).toFixed(2);
    const isPerp = Math.abs(state.deg - 90) < 1;

    const axPx = ox + lenA * unit;
    const bxPx = ox + bx * unit;
    const byPx = oy - by * unit;

    // 投影线段（在 a 方向上）
    const projCol = isPerp ? 'var(--ok-text)' : bx >= 0 ? 'var(--ok-text)' : 'var(--err-text)';
    if (!isPerp) {
      dyn.appendChild(mk('line', { x1: bxPx, y1: byPx, x2: bxPx, y2: oy, stroke: projCol, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
      dyn.appendChild(mk('line', { x1: ox, y1: oy, x2: bxPx, y2: oy, stroke: projCol, 'stroke-width': 6, opacity: 0.45, 'stroke-linecap': 'round' }));
    } else {
      // 直角符号
      dyn.appendChild(mk('polyline', { points: `${ox + 12},${oy} ${ox + 12},${oy - 12} ${ox},${oy - 12}`, fill: 'none', stroke: 'var(--ok-text)', 'stroke-width': 2 }));
    }

    // 合成向量平行四边形淡虚线
    const sumX = ox + (lenA + bx) * unit;
    const sumY = oy - by * unit;
    if (sumX < W - 12 && sumY > 14) {
      dyn.appendChild(mk('line', { x1: axPx, y1: oy, x2: sumX, y2: sumY, stroke: 'var(--plot-muted)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
      dyn.appendChild(mk('line', { x1: bxPx, y1: byPx, x2: sumX, y2: sumY, stroke: 'var(--plot-muted)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
    }

    drawArrow(dyn, ox, oy, axPx, oy, 'var(--primary)', 3.2);
    drawArrow(dyn, ox, oy, bxPx, byPx, '#D97706', 3.2);

    dyn.appendChild(mk('text', { x: axPx - 10, y: oy + 18, 'font-size': 12, 'font-weight': 700, fill: 'var(--primary)' }, 'a (长3)'));
    dyn.appendChild(mk('text', { x: bxPx + (bx >= 0 ? 8 : -32), y: Math.max(20, byPx - 6), 'font-size': 12, 'font-weight': 700, fill: '#B45309' }, `b (${state.lenB.toFixed(1)})`));
    dyn.appendChild(mk('text', { x: W - 16, y: 26, 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700, fill: projCol }, isPerp ? '垂直！投影 = 0 → 点积 = 0' : `夹角 ${state.deg}° · 投影 ${bx.toFixed(2)}`));

    readout.innerHTML = `${renderTex(`\\vec{a}\\cdot\\vec{b} = ${lenA} \\times ${state.lenB.toFixed(1)} \\times \\cos ${state.deg}^\\circ = ${dot}`, false)}`;

    if (user && isPerp && !reached) {
      reached = true;
      onGoal();
    }
  };

  draw(false);
  box.append(
    svg,
    readout,
    makeSlider('\\theta', 0, 180, 15, state.deg, 0, (v) => { state.deg = v; draw(true); }).row,
    makeSlider('|\\vec{b}|', 1, 3, 0.5, state.lenB, 1, (v) => { state.lenB = v; draw(true); }).row
  );
}

/* ==================== 8. 复平面与乘 i 旋转实验 ==================== */
function mountComplexPlane(box, onGoal) {
  const W = 340;
  const H = 216;
  const state = { a: 2, b: 1, rotCount: 0 };
  let reached = false;

  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '复平面与乘 i 逆时针旋转 90 度实验' });
  const cx = 170;
  const cy = 108;
  const unit = 26;

  for (let g = -5; g <= 5; g++) {
    svg.appendChild(mk('line', { x1: cx + g * unit, y1: 10, x2: cx + g * unit, y2: H - 10, class: 'plot-grid' }));
  }
  for (let g = -3; g <= 3; g++) {
    svg.appendChild(mk('line', { x1: 14, y1: cy - g * unit, x2: W - 14, y2: cy - g * unit, class: 'plot-grid' }));
  }
  svg.appendChild(mk('line', { x1: 14, y1: cy, x2: W - 14, y2: cy, class: 'plot-axis' }));
  svg.appendChild(mk('line', { x1: cx, y1: 10, x2: cx, y2: H - 10, class: 'plot-axis' }));
  svg.appendChild(mk('text', { x: W - 18, y: cy - 6, 'text-anchor': 'end', 'font-size': 10.5, 'font-weight': 700, fill: 'var(--text-muted)' }, '实轴 Re'));
  svg.appendChild(mk('text', { x: cx + 6, y: 20, 'font-size': 10.5, 'font-weight': 700, fill: 'var(--text-muted)' }, '虚轴 Im'));

  const dyn = mk('g');
  svg.appendChild(dyn);

  const readout = document.createElement('div');
  readout.className = 'plot-readout';

  const actionRow = document.createElement('div');
  actionRow.className = 'btn-row mt-8';
  actionRow.innerHTML = `
    <button type="button" class="btn btn-primary btn-sm" id="cp-mul-i">点击乘以 i（逆时针转 90°）</button>
    <button type="button" class="btn btn-outline btn-sm" id="cp-reset" style="flex:0 0 86px;">重置</button>
  `;

  const fmtZ = (re, im) => `${re}${im >= 0 ? ' + ' : ' - '}${Math.abs(im)}i`;

  const draw = (user = false) => {
    dyn.innerHTML = '';
    // 计算旋转 rotCount 次后的坐标：(a, b) -> (-b, a)
    let curRe = state.a;
    let curIm = state.b;
    for (let k = 0; k < state.rotCount; k++) {
      const nextRe = -curIm;
      const nextIm = curRe;
      curRe = nextRe;
      curIm = nextIm;
    }

    const px = cx + curRe * unit;
    const py = cy - curIm * unit;
    const conjY = cy + curIm * unit;
    const mod = Math.hypot(curRe, curIm);

    // 若发生旋转，保留原始矢量幽灵线方便对照 90° / 180°
    if (state.rotCount > 0) {
      const ox0 = cx + state.a * unit;
      const oy0 = cy - state.b * unit;
      dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: ox0, y2: oy0, stroke: 'var(--plot-muted)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }));
      dyn.appendChild(mk('circle', { cx: ox0, cy: oy0, r: 4, fill: 'var(--plot-muted)' }));
      dyn.appendChild(mk('text', { x: ox0 + 6, y: oy0 - 4, 'font-size': 10.5, fill: 'var(--text-muted)' }, '原 z'));
    }

    // 勾股模长直角虚线 + 共轭复数
    dyn.appendChild(mk('line', { x1: px, y1: cy, x2: px, y2: py, stroke: 'var(--primary)', 'stroke-width': 1.3, 'stroke-dasharray': '3 3' }));
    dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: px, y2: conjY, stroke: '#8B5CF6', 'stroke-width': 1.5, 'stroke-dasharray': '4 3', opacity: 0.7 }));
    dyn.appendChild(mk('circle', { cx: px, cy: conjY, r: 4.5, fill: '#8B5CF6' }));
    dyn.appendChild(mk('text', { x: px + 8, y: conjY + 4, 'font-size': 10.5, 'font-weight': 700, fill: '#8B5CF6' }, '共轭'));

    // 当前复数矢量
    dyn.appendChild(mk('line', { x1: cx, y1: cy, x2: px, y2: py, stroke: 'var(--primary)', 'stroke-width': 3, 'stroke-linecap': 'round' }));
    dyn.appendChild(mk('circle', { cx: px, cy: py, r: 6.5, fill: 'var(--primary)', stroke: '#FFFFFF', 'stroke-width': 2 }));

    const rotLabels = ['当前 z', '已乘 i（转 90°）', '已乘 i² = -1（掉头 180°！）', '已乘 i³ = -i（转 270°）', '已乘 i⁴ = 1（转回 360°）'];
    const tagTxt = rotLabels[state.rotCount % 4 === 0 && state.rotCount > 0 ? 4 : state.rotCount % 4];
    dyn.appendChild(mk('text', { x: 16, y: 22, 'font-size': 11.5, 'font-weight': 700, fill: state.rotCount >= 2 ? 'var(--ok-text)' : 'var(--primary)' }, tagTxt));

    readout.innerHTML = `${renderTex(`z = ${fmtZ(curRe, curIm)}`, false)} · 虚部 ${renderTex(`${curIm}`, false)} · ${renderTex(`|z| = ${mod.toFixed(2)}`, false)}`;

    if (user && state.rotCount >= 2 && !reached) {
      reached = true;
      onGoal();
    }
  };

  actionRow.querySelector('#cp-mul-i')?.addEventListener('click', () => {
    sfx.tap();
    state.rotCount += 1;
    draw(true);
  });

  actionRow.querySelector('#cp-reset')?.addEventListener('click', () => {
    sfx.tap();
    state.rotCount = 0;
    draw(false);
  });

  draw(false);
  box.append(
    svg,
    readout,
    actionRow,
    makeSlider('a', -3, 3, 1, state.a, 0, (v) => { state.a = v; state.rotCount = 0; draw(false); }).row,
    makeSlider('b', -3, 3, 1, state.b, 0, (v) => { state.b = v; state.rotCount = 0; draw(false); }).row
  );
}

const HIGHSCHOOL_LABS = {
  hs_venn_ops: mountVennOps,
  hs_quad_ineq: mountQuadIneq,
  hs_am_gm_rect: mountAmGmRect,
  hs_parity_fold: mountParityFold,
  hs_exp_log_mirror: mountExpLogMirror,
  hs_trig_quadrant: mountTrigQuadrant,
  hs_vector_dot: mountVectorDot,
  hs_complex_plane: mountComplexPlane
};

export function mountHighschoolLab(container, preset, onGoalReached = () => {}) {
  if (!container || !HIGHSCHOOL_LABS[preset]) return;
  container.innerHTML = '';
  HIGHSCHOOL_LABS[preset](container, onGoalReached);
}
