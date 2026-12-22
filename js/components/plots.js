/**
 * 交互式 SVG 数学图象实验室组件（零依赖、离线可用、支持浅色/深色护眼主题）
 * 支持 7 个高中核心交互预设：quadratic / hook / exp_log / unitcircle / circle / conic / derivative
 */

import { renderTex } from '../math-render.js';

const W = 340;
const H = 240;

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
    try {
      y = fn(x);
    } catch {
      y = NaN;
    }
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
  const updateText = () => {
    val.textContent = Number(input.value).toFixed(digits);
  };
  input.addEventListener('input', () => {
    updateText();
    onChange(Number(input.value));
  });
  updateText();

  row.append(label, input, val);
  return row;
}

function mountPlotPreset(container, cfg) {
  const { xr, yr, params, curves, readout } = cfg;
  const { svg, X, Y } = createCoordinateSvg(xr, yr);
  const state = {};
  params.forEach((p) => {
    state[p.k] = p.v;
  });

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

  const redraw = () => {
    paths.forEach(({ c, p }) => {
      p.setAttribute('d', buildPath((x) => c.fn(state, x), xr, yr, X, Y));
    });
    if (readout) readoutEl.innerHTML = readout(state);
  };

  redraw();
  container.appendChild(svg);
  if (readout) container.appendChild(readoutEl);
  params.forEach((p) => {
    container.appendChild(
      createSliderRow(p, (v) => {
        state[p.k] = v;
        redraw();
      })
    );
  });
}

const PRESETS = {
  quadratic(box) {
    mountPlotPreset(box, {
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
          return `${renderTex(`y = ${P.b.toFixed(1)}x + ${P.c.toFixed(1)}`, false)}（$a=0$ 退化为直线）`.replace('$a=0$', renderTex('a=0', false));
        }
        const axis = (-P.b / (2 * P.a)).toFixed(2);
        const delta = (P.b * P.b - 4 * P.a * P.c).toFixed(1);
        const open = P.a > 0 ? '开口向上' : '开口向下';
        return `${open} · 对称轴 ${renderTex(`x=${axis}`, false)} · ${renderTex(`\\Delta=${delta}`, false)}`;
      }
    });
  },

  hook(box) {
    mountPlotPreset(box, {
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
    mountPlotPreset(box, {
      xr: [-4, 6],
      yr: [-4, 6],
      params: [{ k: 'a', min: 0.2, max: 3.5, step: 0.1, v: 2, fd: 1 }],
      curves: [
        { color: 'var(--plot-muted)', width: 1.4, dashed: true, fn: (_P, x) => x },
        { color: 'var(--primary)', fn: (P, x) => (Math.abs(P.a - 1) < 0.04 ? NaN : Math.pow(P.a, x)) },
        { color: 'var(--plot-accent)', fn: (P, x) => (x <= 0.02 || Math.abs(P.a - 1) < 0.04 ? NaN : Math.log(x) / Math.log(P.a)) }
      ],
      readout: (P) => {
        if (Math.abs(P.a - 1) < 0.04) return '注意：底数不能为 1（请把 $a$ 拖离 1）'.replace('$a$', renderTex('a', false));
        const mono = P.a > 1 ? '均单调递增' : '均单调递减';
        return `<span style="color:var(--primary)">━━</span> ${renderTex(`y=${P.a.toFixed(1)}^x`, false)} &nbsp; <span style="color:var(--plot-accent)">━━</span> ${renderTex(`y=\\log_{${P.a.toFixed(1)}}x`, false)}（${mono}，关于 ${renderTex('y=x', false)} 对称）`;
      }
    });
  },

  unitcircle(box) {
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

    const draw = (th) => {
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
    };

    draw(1.05);
    box.append(svg, cap, createSliderRow({ k: 'theta', tex: '\\theta', min: 0, max: 6.28, step: 0.02, v: 1.05, fd: 2 }, draw));
  },

  circle(box) {
    mountPlotPreset(box, {
      xr: [-6, 6],
      yr: [-5, 5],
      params: [
        { k: 'a', min: -3, max: 3, step: 0.5, v: 1, fd: 1 },
        { k: 'b', min: -3, max: 3, step: 0.5, v: 0.5, fd: 1 },
        { k: 'r', min: 0.5, max: 4, step: 0.5, v: 2.5, fd: 1 }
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
    const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot-svg', role: 'img', 'aria-label': '圆锥曲线离心率交互图' });
    const grp = mk('g');
    const focus = mk('circle', { cx: 170, cy: 120, r: 4.5, fill: 'var(--plot-accent)' });
    svg.append(grp, focus);

    const cap = document.createElement('div');
    cap.className = 'plot-readout';

    const draw = (rawE) => {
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
    };

    draw(0.6);
    box.append(svg, cap, createSliderRow({ k: 'e', min: 0.05, max: 2.0, step: 0.01, v: 0.6, fd: 2 }, draw));
  },

  derivative(box) {
    mountPlotPreset(box, {
      xr: [-3.5, 3.5],
      yr: [-5, 6],
      params: [{ k: 'a', min: -3.5, max: 3.5, step: 0.1, v: -2, fd: 1 }],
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
