/**
 * 迷你自由函数画图器（Mini Desmos · v1.15.1）
 * 复用零 eval 的 math-eval.js 表达式引擎：自由输入任意 f(x) 与 g(x)，支持单指平移/缩放，自动标出零点、极值点与两曲线交点
 */

import { compileRealFn } from '../math-eval.js';
import { escapeHtml } from '../math-render.js';
import { icon } from './icons.js';
import { sfx } from './sfx.js';

const PRESETS = [
  { label: '三次极值', f: 'x^3 - 3x', g: '' },
  { label: '指对交点', f: 'x*e^x - 1', g: '' },
  { label: '对数零点', f: 'ln(x) + x - 2', g: '' },
  { label: '对勾函数', f: 'x + 4/x', g: '' },
  { label: '方程求根', f: 'x^2 - 2', g: 'x' }
];

const GRAPH_KEYPAD_KEYS = [
  { label: 'x', insert: 'x' },
  { label: '^', insert: '^' },
  { label: 'sqrt(', insert: 'sqrt(' },
  { label: 'ln(', insert: 'ln(' },
  { label: 'e^', insert: 'e^' },
  { label: 'sin(', insert: 'sin(' },
  { label: 'cos(', insert: 'cos(' },
  { label: 'abs(', insert: 'abs(' },
  { label: '(', insert: '(' },
  { label: ')', insert: ')' }
];

function bisectRoot(diffFn, a, b, iters = 24) {
  let lo = a;
  let hi = b;
  let flo = diffFn(lo);
  for (let i = 0; i < iters; i++) {
    const mid = (lo + hi) / 2;
    const fm = diffFn(mid);
    if (!Number.isFinite(fm)) return NaN;
    if (Math.abs(fm) < 1e-7) return mid;
    if ((flo > 0 && fm > 0) || (flo < 0 && fm < 0)) {
      lo = mid;
      flo = fm;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

/**
 * 纯数学分析：在 [xMin, xMax] 自动找零点、极值点与交点（供组件与 Node 单元测试共用）
 */
export function analyzeFunctionFeatures(fn1, fn2, xMin, xMax) {
  const roots = [];
  const extrema = [];
  const intersections = [];
  if (!fn1) return { roots, extrema, intersections };

  const N = 320;
  const step = (xMax - xMin) / N;
  const addUnique = (arr, x, y, extra) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(y) > 500) return;
    if (arr.some((p) => Math.abs(p.x - x) < step * 1.8)) return;
    const rx = Math.abs(x) < 1e-4 ? 0 : Number(x.toFixed(2));
    const ry = Math.abs(y) < 1e-4 ? 0 : Number(y.toFixed(2));
    arr.push(extra ? { x: rx, y: ry, ...extra } : { x: rx, y: ry });
  };

  const refineExtremum = (fn, a, b, isMax) => {
    let lo = a;
    let hi = b;
    const phi = 0.6180339887;
    for (let k = 0; k < 18; k++) {
      const m1 = hi - (hi - lo) * phi;
      const m2 = lo + (hi - lo) * phi;
      const v1 = fn(m1);
      const v2 = fn(m2);
      if (!Number.isFinite(v1) || !Number.isFinite(v2)) break;
      if (isMax ? v1 < v2 : v1 > v2) lo = m1;
      else hi = m2;
    }
    return (lo + hi) / 2;
  };

  let prevX = xMin;
  let prevY = fn1(prevX);
  let prevSlope = NaN;
  let prevDiff = fn2 ? prevY - fn2(prevX) : NaN;

  for (let i = 1; i <= N; i++) {
    const x = xMin + i * step;
    const y = fn1(x);
    const ok = Number.isFinite(y) && Number.isFinite(prevY) && Math.abs(y - prevY) < (xMax - xMin) * 8;

    if (ok) {
      if (Math.abs(y) < 1e-4) {
        addUnique(roots, x, 0);
      } else if ((prevY < 0 && y > 0) || (prevY > 0 && y < 0)) {
        const rx = bisectRoot(fn1, prevX, x);
        if (Number.isFinite(rx) && Math.abs(fn1(rx)) < 0.2) addUnique(roots, rx, 0);
      }

      const slope = (y - prevY) / step;
      if (Number.isFinite(prevSlope) && ((prevSlope > 0 && slope < 0) || (prevSlope < 0 && slope > 0))) {
        const isMax = prevSlope > 0;
        const ex = refineExtremum(fn1, prevX - step, x, isMax);
        const ey = fn1(ex);
        if (Number.isFinite(ey)) addUnique(extrema, ex, ey, { kind: isMax ? 'max' : 'min' });
      }
      prevSlope = slope;
    } else {
      prevSlope = NaN;
    }

    if (fn2) {
      const y2 = fn2(x);
      const diff = Number.isFinite(y) && Number.isFinite(y2) ? y - y2 : NaN;
      if (Number.isFinite(diff) && Number.isFinite(prevDiff) && Math.abs(diff - prevDiff) < (xMax - xMin) * 8) {
        if (Math.abs(diff) < 1e-4) {
          addUnique(intersections, x, y);
        } else if ((prevDiff < 0 && diff > 0) || (prevDiff > 0 && diff < 0)) {
          const ix = bisectRoot((t) => fn1(t) - fn2(t), prevX, x);
          if (Number.isFinite(ix)) addUnique(intersections, ix, fn1(ix));
        }
      }
      prevDiff = diff;
    }

    prevX = x;
    prevY = y;
  }

  return {
    roots: roots.slice(0, 8),
    extrema: extrema.slice(0, 6),
    intersections: intersections.slice(0, 8)
  };
}

export function openGraphPlotterModal({ initialExpr = 'x^3 - 3x', initialG = '', onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  let exprF = initialExpr;
  let exprG = initialG;
  let activeInputId = 'gp-input-f';
  let centerX = 0;
  let centerY = 0;
  let spanX = 12; // [-6, 6]
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  const render = () => {
    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="gp-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div id="gp-title" style="font-size:15px;font-weight:700;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">自由函数画图器</div>
            <div class="section-hint" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">迷你 Desmos · 自动标零点、极值与交点</div>
          </div>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button type="button" class="icon-btn" id="gp-zoom-in" style="width:32px;height:32px;font-weight:800;" aria-label="放大">+</button>
            <button type="button" class="icon-btn" id="gp-zoom-out" style="width:32px;height:32px;font-weight:800;" aria-label="缩小">−</button>
          </div>
        </div>

        <div class="segment-bar" style="margin-bottom:8px;">
          ${PRESETS.map((p, i) => `<button type="button" class="chapter-chip" data-gp-preset="${i}">${escapeHtml(p.label)}</button>`).join('')}
          <button type="button" class="chapter-chip" id="gp-reset-view">重置视野</button>
        </div>

        <div class="challenge-stage">
          <div class="card card-compact">
            <div class="ms-canvas-wrap">
              <canvas id="gp-canvas" class="ms-canvas" style="height:250px;"></canvas>
            </div>

            <div class="list-stack mt-8">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="badge badge-primary" style="flex-shrink:0;">f(x) =</span>
                <input id="gp-input-f" class="field-input" type="text" value="${escapeHtml(exprF)}" placeholder="如 x^3 - 3x、|x|-1、ln(x)+x-2">
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="badge badge-ok" style="flex-shrink:0;">g(x) =</span>
                <input id="gp-input-g" class="field-input" type="text" value="${escapeHtml(exprG)}" placeholder="选填第二条函数（自动找交点）">
              </div>
              <div class="math-keypad" id="gp-keypad">
                ${GRAPH_KEYPAD_KEYS.map(
                  (k) => `<button type="button" class="math-key-btn" data-gp-key="${escapeHtml(k.insert)}">${escapeHtml(k.label)}</button>`
                ).join('')}
              </div>
            </div>

            <div id="gp-err-box" class="feedback-banner err mt-8 hidden"></div>

            <div class="info-box mt-8" id="gp-features-box" style="font-size:12.5px;"></div>
          </div>
        </div>
      </div>
    `;

    const canvas = root.querySelector('#gp-canvas');
    const ctx2d = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(280, canvas.clientWidth || 330);
    const cssH = 250;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx2d.scale(dpr, dpr);

    const draw = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      const curF = compileRealFn(exprF);
      const curG = exprG.trim() ? compileRealFn(exprG) : null;
      const spanY = spanX * (cssH / cssW);
      const xMin = centerX - spanX / 2;
      const xMax = centerX + spanX / 2;
      const yMin = centerY - spanY / 2;
      const yMax = centerY + spanY / 2;
      const toX = (x) => ((x - xMin) / (xMax - xMin)) * cssW;
      const toY = (y) => ((yMax - y) / (yMax - yMin)) * cssH;

      ctx2d.fillStyle = dark ? '#0F172A' : '#FAFCFF';
      ctx2d.fillRect(0, 0, cssW, cssH);

      // 自适应网格步长
      const rawStep = spanX / 8;
      const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(0.01, rawStep))));
      const gridStep = rawStep / pow10 >= 5 ? 5 * pow10 : rawStep / pow10 >= 2 ? 2 * pow10 : pow10;

      ctx2d.strokeStyle = dark ? '#1E2D47' : '#E6ECF5';
      ctx2d.lineWidth = 1;
      for (let gx = Math.ceil(xMin / gridStep) * gridStep; gx <= xMax; gx += gridStep) {
        const px = toX(gx);
        ctx2d.beginPath(); ctx2d.moveTo(px, 0); ctx2d.lineTo(px, cssH); ctx2d.stroke();
      }
      for (let gy = Math.ceil(yMin / gridStep) * gridStep; gy <= yMax; gy += gridStep) {
        const py = toY(gy);
        ctx2d.beginPath(); ctx2d.moveTo(0, py); ctx2d.lineTo(cssW, py); ctx2d.stroke();
      }

      // 坐标轴与刻度
      const ox = toX(0);
      const oy = toY(0);
      ctx2d.strokeStyle = dark ? '#64748B' : '#94A3B8';
      ctx2d.lineWidth = 1.4;
      if (oy >= 0 && oy <= cssH) { ctx2d.beginPath(); ctx2d.moveTo(0, oy); ctx2d.lineTo(cssW, oy); ctx2d.stroke(); }
      if (ox >= 0 && ox <= cssW) { ctx2d.beginPath(); ctx2d.moveTo(ox, 0); ctx2d.lineTo(ox, cssH); ctx2d.stroke(); }

      ctx2d.fillStyle = dark ? '#94A3B8' : '#64748B';
      ctx2d.font = '600 10px system-ui, sans-serif';
      const fmtTick = (v) => (Math.abs(v) < 1e-6 ? '0' : Number(v.toFixed(2)).toString());
      if (oy >= 0 && oy <= cssH - 14) {
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'top';
        for (let gx = Math.ceil(xMin / gridStep) * gridStep; gx <= xMax; gx += gridStep) {
          if (Math.abs(gx) < gridStep * 0.1) continue;
          const px = toX(gx);
          if (px < 14 || px > cssW - 14) continue;
          ctx2d.fillText(fmtTick(gx), px, oy + 3);
        }
      }
      if (ox >= 18 && ox <= cssW) {
        ctx2d.textAlign = 'right';
        ctx2d.textBaseline = 'middle';
        for (let gy = Math.ceil(yMin / gridStep) * gridStep; gy <= yMax; gy += gridStep) {
          if (Math.abs(gy) < gridStep * 0.1) continue;
          const py = toY(gy);
          if (py < 10 || py > cssH - 10) continue;
          ctx2d.fillText(fmtTick(gy), ox - 4, py);
        }
      }

      const plotCurve = (fn, strokeColor) => {
        if (!fn) return;
        ctx2d.strokeStyle = strokeColor;
        ctx2d.lineWidth = 2.6;
        ctx2d.beginPath();
        let pen = false;
        let prevY = null;
        const N = 320;
        for (let i = 0; i <= N; i++) {
          const x = xMin + ((xMax - xMin) * i) / N;
          const y = fn(x);
          const ok = Number.isFinite(y) && y >= yMin - spanY * 2 && y <= yMax + spanY * 2;
          const jump = prevY !== null && Math.abs(y - prevY) > spanY * 3;
          if (ok && !jump) {
            const px = toX(x);
            const py = toY(y);
            if (!pen) ctx2d.moveTo(px, py);
            else ctx2d.lineTo(px, py);
            pen = true;
          } else {
            pen = false;
          }
          prevY = ok ? y : null;
        }
        ctx2d.stroke();
      };

      plotCurve(curF, dark ? '#60A5FA' : '#2563EB');
      plotCurve(curG, dark ? '#34D399' : '#059669');

      // 特征点标注（红=零点，橙=极值，紫=交点）
      const feats = analyzeFunctionFeatures(curF, curG, xMin, xMax);
      const drawDot = (pt, color) => {
        const px = toX(pt.x);
        const py = toY(pt.y);
        if (px < -10 || px > cssW + 10 || py < -10 || py > cssH + 10) return;
        ctx2d.fillStyle = color;
        ctx2d.beginPath();
        ctx2d.arc(px, py, 4.8, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.strokeStyle = '#FFFFFF';
        ctx2d.lineWidth = 1.5;
        ctx2d.stroke();
      };
      feats.roots.forEach((pt) => drawDot(pt, '#E11D48'));
      feats.extrema.forEach((pt) => drawDot(pt, '#F59E0B'));
      feats.intersections.forEach((pt) => drawDot(pt, '#7C3AED'));

      const errBox = root.querySelector('#gp-err-box');
      if (errBox) {
        const errs = [];
        if (exprF.trim() && !curF) {
          errs.push('f(x) 语法有误，支持 + - * / ^、|x|、x²、sqrt、ln、sin、cos、abs、e、pi 与变量 x。');
        }
        if (exprG.trim() && !curG) {
          errs.push('g(x) 语法有误，请检查括号与运算符。');
        }
        if (errs.length) {
          errBox.textContent = errs.join(' ');
          errBox.classList.remove('hidden');
        } else {
          errBox.textContent = '';
          errBox.classList.add('hidden');
        }
      }

      const box = root.querySelector('#gp-features-box');
      if (box) {
        const fmtPts = (arr) => (arr.length ? arr.map((p) => `${p.kind === 'max' ? '极大' : p.kind === 'min' ? '极小' : ''}(${p.x}, ${p.y})`).join('、') : '当前视野内无');
        box.innerHTML = `
          <div><strong style="color:#E11D48;">零点 f(x)=0：</strong>${fmtPts(feats.roots)}</div>
          <div style="margin-top:3px;"><strong style="color:#D97706;">极值点：</strong>${fmtPts(feats.extrema)}</div>
          ${curG ? `<div style="margin-top:3px;"><strong style="color:#7C3AED;">交点 f(x)=g(x)：</strong>${fmtPts(feats.intersections)}</div>` : ''}
        `;
      }
    };

    draw();

    const inpF = root.querySelector('#gp-input-f');
    const inpG = root.querySelector('#gp-input-g');
    inpF?.addEventListener('focus', () => { activeInputId = 'gp-input-f'; });
    inpG?.addEventListener('focus', () => { activeInputId = 'gp-input-g'; });

    root.querySelectorAll('[data-gp-key]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        const inp = root.querySelector(`#${activeInputId}`) || inpF;
        if (!inp || inp.disabled) return;
        const ins = btn.dataset.gpKey || '';
        const start = inp.selectionStart ?? inp.value.length;
        const end = inp.selectionEnd ?? inp.value.length;
        inp.value = inp.value.slice(0, start) + ins + inp.value.slice(end);
        const nextPos = start + ins.length;
        inp.focus();
        inp.setSelectionRange(nextPos, nextPos);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      e.preventDefault();
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const spanY = spanX * (cssH / cssW);
      centerX -= (dx / cssW) * spanX;
      centerY += (dy / cssH) * spanY;
      draw();
    });
    const endDrag = () => { dragging = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    root.querySelector('#gp-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#gp-zoom-in')?.addEventListener('click', () => { sfx.tap(); spanX = Math.max(2, spanX * 0.72); draw(); });
    root.querySelector('#gp-zoom-out')?.addEventListener('click', () => { sfx.tap(); spanX = Math.min(60, spanX * 1.38); draw(); });
    root.querySelector('#gp-reset-view')?.addEventListener('click', () => { sfx.tap(); centerX = 0; centerY = 0; spanX = 12; draw(); });

    root.querySelectorAll('[data-gp-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        const p = PRESETS[Number(btn.dataset.gpPreset)];
        if (!p) return;
        exprF = p.f;
        exprG = p.g;
        centerX = 0;
        centerY = 0;
        spanX = 12;
        render();
      });
    });

    root.querySelector('#gp-input-f')?.addEventListener('input', (e) => {
      exprF = e.target.value;
      draw();
    });
    root.querySelector('#gp-input-g')?.addEventListener('input', (e) => {
      exprG = e.target.value;
      draw();
    });
  };

  render();
}
