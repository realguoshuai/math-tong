/**
 * 交互式 SVG 数学图象实验室（v3.0.0：7 个动态实验 + Brilliant 式动手调参过关挑战）
 */

import { renderRichText, renderTex } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { burstConfetti, sfx } from './sfx.js';

const W = 340;
const H = 240;

const MISSIONS = {
  quadratic: {
    goalText: '挑战：拖动滑杆让抛物线与 $x$ 轴**相切**（$|\\Delta| \\le 0.3$ 且 $a \\ne 0$）',
    check: (P) => Math.abs(P.a) >= 0.15 && Math.abs(P.b * P.b - 4 * P.a * P.c) <= 0.3
  },
  hook: {
    goalText: '挑战：拖动 $k$ 让正半轴最小值恰好等于 **$4$**',
    check: (P) => Math.abs(P.k - 4) <= 0.15
  },
  exp_log: {
    goalText: '挑战：拖动底数 $a$ 让指数与对数函数同时变为**单调递减**',
    check: (P) => P.a >= 0.2 && P.a <= 0.85
  },
  unitcircle: {
    goalText: '挑战：拖动角 $\\theta$ 找到使 **$\\sin\\theta \\approx 0.50$** 的位置（$30^\\circ$ 或 $150^\\circ$）',
    check: (P) => Math.abs(Math.sin(P.theta) - 0.5) <= 0.045
  },
  circle: {
    goalText: '挑战：把圆心移到第一象限，调出半径 **$r = 3.0$** 的圆',
    check: (P) => P.a > 0 && P.b > 0 && Math.abs(P.r - 3) <= 0.1
  },
  conic: {
    goalText: '挑战：拖动离心率 $e$ 把图形变成**双曲线**（$e \\ge 1.35$）',
    check: (P) => P.e >= 1.35
  },
  derivative: {
    goalText: '挑战：拖动 $a$ 让 $f(x)$ 的非零极值点恰好落在 **$x = 2$** 处',
    check: (P) => Math.abs(P.a + 3) <= 0.12
  }
};

function mk(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function niceStep(range) {
  const r = range / 8;
  const p = Math.pow(10, Math.floor(Math.log10(r)));
  const m = r / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

function createCoordinateSvg(xr, yr) {
  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '数学函数交互图象' });
  const g = mk('g');
  const [x0, x1] = xr;
  const [y0, y1] = yr;
  const X = (x) => ((x - x0) / (x1 - x0)) * (W - 30) + 20;
  const Y = (y) => ((y1 - y) / (y1 - y0)) * (H - 22) + 11;

  const stepX = niceStep(x1 - x0);
  for (let gx = Math.ceil(x0 / stepX) * stepX; gx <= x1; gx += stepX) {
    g.appendChild(mk('line', { x1: X(gx), y1: 8, x2: X(gx), y2: H - 10, class: 'plot-grid' }));
  }
  const stepY = niceStep(y1 - y0);
  for (let gy = Math.ceil(y0 / stepY) * stepY; gy <= y1; gy += stepY) {
    g.appendChild(mk('line', { x1: 20, y1: Y(gy), x2: W - 10, y2: Y(gy), class: 'plot-grid' }));
  }

  const yx = Math.max(y0, Math.min(0, y1));
  const xy = Math.max(x0, Math.min(0, x1));
  g.appendChild(mk('line', { x1: 20, y1: Y(yx), x2: W - 10, y2: Y(yx), class: 'plot-axis' }));
  g.appendChild(mk('line', { x1: X(xy), y1: 8, x2: X(xy), y2: H - 10, class: 'plot-axis' }));
  g.appendChild(mk('path', { d: `M${W - 10},${Y(yx)} l-7,-3.5 l0,7 z`, class: 'plot-arrow' }));
  g.appendChild(mk('path', { d: `M${X(xy)},8 l-3.5,7 l7,0 z`, class: 'plot-arrow' }));

  svg.appendChild(g);
  return { svg, X, Y };
}

function buildPath(fn, xr, yr, X, Y, steps = 320) {
  let d = '';
  let pen = false;
  let prevY = null;
  const yPad = (yr[1] - yr[0]) * 0.55;
  for (let i = 0; i <= steps; i++) {
    const x = xr[0] + ((xr[1] - xr[0]) * i) / steps;
    let y;
    try { y = fn(x); } catch { y = NaN; }
    const valid = Number.isFinite(y) && y >= yr[0] - yPad && y <= yr[1] + yPad;
    const jumped = prevY !== null && Math.abs(y - prevY) > (yr[1] - yr[0]) * 0.9;
    if (valid && !jumped) {
      d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
      pen = true;
    } else {
      pen = false;
    }
    prevY = valid ? y : null;
  }
  return d;
}

function createSliderRow(param, onChange) {
  const row = document.createElement('div');
  row.className = 'plot-slider-row';

  const label = document.createElement('span');
  label.className = 'plot-slider-label';
  label.innerHTML = renderTex(param.tex || param.k, false);

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'plot-range';
  input.min = String(param.min);
  input.max = String(param.max);
  input.step = String(param.step ?? 0.1);
  input.value = String(param.v);

  const val = document.createElement('b');
  val.className = 'plot-slider-val';
  const digits = param.fd ?? (param.step >= 1 ? 0 : 1);
  const updateText = () => { val.textContent = Number(input.value).toFixed(digits); };
  input.addEventListener('input', () => {
    updateText();
    onChange(Number(input.value));
  });
  updateText();

  row.append(label, input, val);
  return row;
}

function createMissionBanner(preset) {
  const m = MISSIONS[preset];
  if (!m) return { el: null, evaluate: () => {} };
  const el = document.createElement('div');
  let clearedNow = Boolean(store.getState().labCleared?.[preset]);
  const renderBanner = (hit) => {
    el.className = `plot-mission ${clearedNow || hit ? 'cleared' : ''}`;
    el.innerHTML = `
      <span style="display:flex;align-items:center;gap:6px;">
        ${icon(clearedNow || hit ? 'checkCircle' : 'target', 16)}
        <span>${renderRichText(m.goalText)}</span>
      </span>
      <span class="badge ${clearedNow || hit ? 'badge-ok' : 'badge-primary'}">${clearedNow || hit ? '已通关' : '待解锁'}</span>
    `;
  };
  renderBanner(false);
  return {
    el,
    evaluate(state, userTriggered) {
      if (!userTriggered) return;
      const hit = m.check(state);
      if (hit && !clearedNow) {
        clearedNow = true;
        store.markLabCleared(preset);
        sfx.ko();
        burstConfetti();
        renderBanner(true);
      }
    }
  };
}

function mountPlotPreset(container, preset, cfg) {
  const { xr, yr, params, curves, readout } = cfg;
  const mission = createMissionBanner(preset);
  if (mission.el) container.appendChild(mission.el);

  const { svg, X, Y } = createCoordinateSvg(xr, yr);
  const state = {};
  params.forEach((p) => { state[p.k] = p.v; });

  const paths = curves.map((c) => {
    const p = mk('path', {
      fill: 'none',
      stroke: c.color,
      'stroke-width': c.width ?? 2.4,
      'stroke-linecap': 'round',
      ...(c.dashed ? { 'stroke-dasharray': '5 4' } : {})
    });
    svg.appendChild(p);
    return { c, p };
  });

  const readoutEl = document.createElement('div');
  readoutEl.className = 'plot-readout';

  const redraw = (userTriggered = false) => {
    paths.forEach(({ c, p }) => {
      p.setAttribute('d', buildPath((x) => c.fn(state, x), xr, yr, X, Y));
    });
    if (readout) readoutEl.innerHTML = readout(state);
    mission.evaluate(state, userTriggered);
  };

  redraw(false);
  container.appendChild(svg);
  if (readout) container.appendChild(readoutEl);
  params.forEach((p) => {
    container.appendChild(
      createSliderRow(p, (v) => {
        state[p.k] = v;
        redraw(true);
      })
    );
  });
}

const PRESETS = {
  quadratic(box) {
    mountPlotPreset(box, 'quadratic', {
      xr: [-5, 5],
      yr: [-5, 6],
      params: [
        { k: 'a', min: -2, max: 2, step: 0.2, v: 1, fd: 1 },
        { k: 'b', min: -4, max: 4, step: 0.5, v: -2, fd: 1 },
        { k: 'c', min: -4, max: 4, step: 0.5, v: -1, fd: 1 }
      ],
      curves: [{ color: 'var(--primary)', fn: (P, x) => P.a * x * x + P.b * x + P.c }],
      readout: (P) => {
        if (Math.abs(P.a) < 0.05) {
          return `${renderTex(`y = ${P.b.toFixed(1)}x + ${P.c.toFixed(1)}`, false)}（${renderTex('a=0', false)} 退化为直线）`;
        }
        const axis = (-P.b / (2 * P.a)).toFixed(2);
        const delta = (P.b * P.b - 4 * P.a * P.c).toFixed(1);
        const open = P.a > 0 ? '开口向上' : '开口向下';
        return `${open} · 对称轴 ${renderTex(`x=${axis}`, false)} · ${renderTex(`\\Delta=${delta}`, false)}`;
      }
    });
  },

  hook(box) {
    mountPlotPreset(box, 'hook', {
      xr: [-6, 6],
      yr: [-7, 7],
      params: [{ k: 'k', min: 0.5, max: 6, step: 0.5, v: 2, fd: 1 }],
      curves: [{ color: 'var(--primary)', fn: (P, x) => (Math.abs(x) < 0.06 ? NaN : x + P.k / x) }],
      readout: (P) => {
        const s = Math.sqrt(P.k).toFixed(2);
        const minV = (2 * Math.sqrt(P.k)).toFixed(2);
        return `${renderTex(`f(x)=x+\\frac{${P.k.toFixed(1)}}{x}`, false)} · 拐点 ${renderTex(`x=\\pm ${s}`, false)} · 正半轴最小值 ${renderTex(minV, false)}`;
      }
    });
  },

  exp_log(box) {
    mountPlotPreset(box, 'exp_log', {
      xr: [-4, 6],
      yr: [-4, 6],
      params: [{ k: 'a', min: 0.2, max: 3.5, step: 0.1, v: 2, fd: 1 }],
      curves: [
        { color: 'var(--plot-muted)', width: 1.4, dashed: true, fn: (_P, x) => x },
        { color: 'var(--primary)', fn: (P, x) => (Math.abs(P.a - 1) < 0.04 ? NaN : Math.pow(P.a, x)) },
        { color: 'var(--plot-accent)', fn: (P, x) => (x <= 0.02 || Math.abs(P.a - 1) < 0.04 ? NaN : Math.log(x) / Math.log(P.a)) }
      ],
      readout: (P) => {
        if (Math.abs(P.a - 1) < 0.04) return `注意：底数不能为 1（请把 ${renderTex('a', false)} 拖离 1）`;
        const mono = P.a > 1 ? '均单调递增' : '均单调递减';
        return `<span style="color:var(--primary)">━━</span> ${renderTex(`y=${P.a.toFixed(1)}^x`, false)} &nbsp; <span style="color:var(--plot-accent)">━━</span> ${renderTex(`y=\\log_{${P.a.toFixed(1)}}x`, false)}（${mono}）`;
      }
    });
  },

  unitcircle(box) {
    const mission = createMissionBanner('unitcircle');
    if (mission.el) box.appendChild(mission.el);

    const cx = 120;
    const cy = 112;
    const R = 86;
    const svg = mk('svg', { viewBox: '0 0 260 226', class: 'plot-svg', role: 'img', 'aria-label': '单位圆交互图' });
    svg.appendChild(mk('circle', { cx, cy, r: R, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2 }));
    svg.appendChild(mk('line', { x1: 12, y1: cy, x2: 248, y2: cy, class: 'plot-axis' }));
    svg.appendChild(mk('line', { x1: cx, y1: 8, x2: cx, y2: 216, class: 'plot-axis' }));

    const rad = mk('line', { stroke: 'var(--plot-accent)', 'stroke-width': 2.5 });
    const cosL = mk('line', { stroke: 'var(--primary)', 'stroke-width': 3.5 });
    const sinL = mk('line', { stroke: '#D97706', 'stroke-width': 3.5 });
    const dot = mk('circle', { r: 5, fill: 'var(--plot-accent)' });
    const arc = mk('path', { fill: 'none', stroke: 'var(--plot-accent)', 'stroke-width': 1.6 });
    const ang = mk('text', { 'font-size': 12.5, fill: 'var(--text-muted)' });
    [rad, cosL, sinL, arc, dot, ang].forEach((n) => svg.appendChild(n));

    const cap = document.createElement('div');
    cap.className = 'plot-readout';

    const draw = (th, userTriggered = false) => {
      const x = Math.cos(th);
      const y = Math.sin(th);
      const px = cx + R * x;
      const py = cy - R * y;
      rad.setAttribute('x1', cx); rad.setAttribute('y1', cy); rad.setAttribute('x2', px); rad.setAttribute('y2', py);
      cosL.setAttribute('x1', cx); cosL.setAttribute('y1', cy); cosL.setAttribute('x2', px); cosL.setAttribute('y2', cy);
      sinL.setAttribute('x1', px); sinL.setAttribute('y1', cy); sinL.setAttribute('x2', px); sinL.setAttribute('y2', py);
      dot.setAttribute('cx', px); dot.setAttribute('cy', py);
      const d = th % (2 * Math.PI);
      arc.setAttribute('d', d > 0.08 ? `M${cx + 24},${cy} A24,24 0 ${d > Math.PI ? 1 : 0},0 ${cx + 24 * Math.cos(-d)},${cy + 24 * Math.sin(-d)}` : '');
      ang.setAttribute('x', cx + 34);
      ang.setAttribute('y', cy - 22);
      ang.textContent = `${(th / Math.PI).toFixed(2)}π rad`;
      const deg = Math.round((th / Math.PI) * 180);
      cap.innerHTML = `${renderTex(`\\theta=${deg}^\\circ`, false)} &nbsp; <span style="color:var(--primary)">${renderTex(`\\cos\\theta=${x.toFixed(2)}`, false)}</span> &nbsp; <span style="color:#D97706">${renderTex(`\\sin\\theta=${y.toFixed(2)}`, false)}</span>`;
      mission.evaluate({ theta: th }, userTriggered);
    };

    draw(1.15, false);
    box.append(svg, cap, createSliderRow({ k: 'theta', tex: '\\theta', min: 0, max: 6.28, step: 0.02, v: 1.15, fd: 2 }, (v) => draw(v, true)));
  },

  circle(box) {
    mountPlotPreset(box, 'circle', {
      xr: [-6, 6],
      yr: [-5, 5],
      params: [
        { k: 'a', min: -3, max: 3, step: 0.5, v: -1, fd: 1 },
        { k: 'b', min: -3, max: 3, step: 0.5, v: 0.5, fd: 1 },
        { k: 'r', min: 0.5, max: 4, step: 0.5, v: 2, fd: 1 }
      ],
      curves: [
        {
          color: 'var(--primary)',
          fn: (P, x) => {
            const inside = P.r * P.r - (x - P.a) * (x - P.a);
            return inside < 0 ? NaN : P.b + Math.sqrt(inside);
          }
        },
        {
          color: 'var(--primary)',
          fn: (P, x) => {
            const inside = P.r * P.r - (x - P.a) * (x - P.a);
            return inside < 0 ? NaN : P.b - Math.sqrt(inside);
          }
        }
      ],
      readout: (P) => `圆心 ${renderTex(`(${P.a.toFixed(1)},\\,${P.b.toFixed(1)})`, false)} · 半径 ${renderTex(`r=${P.r.toFixed(1)}`, false)}`
    });
  },

  conic(box) {
    const mission = createMissionBanner('conic');
    if (mission.el) box.appendChild(mission.el);

    const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '圆锥曲线离心率交互图' });
    const grp = mk('g');
    const focus = mk('circle', { cx: 170, cy: 120, r: 4.5, fill: 'var(--plot-accent)' });
    svg.append(grp, focus);

    const cap = document.createElement('div');
    cap.className = 'plot-readout';

    const draw = (rawE, userTriggered = false) => {
      const e = Math.max(0.05, rawE);
      grp.innerHTML = '';
      let shape;
      let name;
      let hint = '';
      if (e < 0.995) {
        const a = 90;
        const c = a * e;
        const b = Math.sqrt(Math.max(1, a * a - c * c));
        shape = mk('ellipse', {
          cx: 170 - c, cy: 120, rx: a, ry: b,
          fill: 'color-mix(in srgb, var(--primary) 12%, transparent)',
          stroke: 'var(--primary)', 'stroke-width': 2.2
        });
        focus.setAttribute('cx', 170 - c);
        name = '椭圆';
        hint = e < 0.45 ? '（越接近 0 越圆）' : '（越接近 1 越扁）';
      } else if (e <= 1.015) {
        const p = 52;
        let d = '';
        for (let t = -32; t <= 32; t++) {
          const y = t * 3.2;
          const x = (y * y) / (2 * p);
          d += `${t === -32 ? 'M' : 'L'}${(110 + x).toFixed(1)},${(120 - y).toFixed(1)} `;
        }
        shape = mk('path', { d, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.2 });
        focus.setAttribute('cx', 110 + p / 2);
        name = '抛物线';
        hint = '（到焦点与准线距离相等）';
      } else {
        const a = 48;
        const b = a * Math.sqrt(e * e - 1);
        let d = '';
        for (const s of [1, -1]) {
          for (let i = -30; i <= 30; i++) {
            const t = i * 0.06;
            const x = a * Math.cosh(t);
            const y = b * Math.sinh(t);
            d += `${i === -30 ? 'M' : 'L'}${(170 + s * x).toFixed(1)},${(120 - y).toFixed(1)} `;
          }
        }
        shape = mk('path', { d, fill: 'none', stroke: 'var(--primary)', 'stroke-width': 2.2 });
        focus.setAttribute('cx', 170 + a * e);
        name = '双曲线';
        hint = '（e 越大开口越宽）';
      }
      grp.appendChild(shape);
      cap.innerHTML = `${renderTex(`e=${e.toFixed(2)}`, false)} → <strong>${name}</strong>${hint}`;
      mission.evaluate({ e }, userTriggered);
    };

    draw(0.6, false);
    box.append(svg, cap, createSliderRow({ k: 'e', min: 0.05, max: 2.0, step: 0.01, v: 0.6, fd: 2 }, (v) => draw(v, true)));
  },

  derivative(box) {
    mountPlotPreset(box, 'derivative', {
      xr: [-3.5, 3.5],
      yr: [-5, 6],
      params: [{ k: 'a', min: -3.5, max: 3.5, step: 0.1, v: -1.5, fd: 1 }],
      curves: [
        { color: 'var(--primary)', fn: (P, x) => x * x * x + P.a * x * x + 1 },
        { color: 'var(--plot-accent)', fn: (P, x) => 3 * x * x + 2 * P.a * x }
      ],
      readout: (P) => {
        const x2 = ((-2 * P.a) / 3).toFixed(2);
        return `<span style="color:var(--primary)">━━</span> ${renderTex('f(x)=x^3+ax^2+1', false)} &nbsp; <span style="color:var(--plot-accent)">━━</span> ${renderTex("f'(x)", false)} · 极值点 ${renderTex(`x=0,\\,${x2}`, false)}`;
      }
    });
  }
};

export function mountPlotWidget(container, preset) {
  if (!container || !PRESETS[preset]) return;
  container.innerHTML = '';
  PRESETS[preset](container);
}
