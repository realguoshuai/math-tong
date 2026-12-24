/**
 * 悬浮透明草稿纸画板（v1.10.0）：适配手机/平板做题时边看题干边演算，零外部依赖
 */

import { icon } from './icons.js';
import { sfx } from './sfx.js';

let overlay = null;
let canvas = null;
let ctx2d = null;
let strokes = [];
let currentStroke = null;
let drawing = false;
let tool = 'pen'; // 'pen' | 'eraser'
let color = '#1D4ED8';
let paperMode = false;
let onAiGradeCallback = null;

const COLORS = [
  { id: 'blue', value: '#1D4ED8', label: '蓝笔' },
  { id: 'ink', value: '#0F172A', label: '黑笔' },
  { id: 'red', value: '#DC2626', label: '红笔' }
];

function ensureOverlay() {
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'scratchpad-overlay';
  overlay.className = 'scratchpad-overlay hidden';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', '透明草稿纸画板');
  overlay.innerHTML = `
    <div class="scratchpad-hint" id="sp-hint">透明草稿纸 · 直接在题面上列算式</div>
    <canvas id="scratchpad-canvas" class="scratchpad-canvas"></canvas>
    <div class="scratchpad-toolbar">
      <div class="scratchpad-colors">
        ${COLORS.map(
          (c, i) => `<button type="button" class="sp-color-btn ${i === 0 ? 'active' : ''}" data-sp-color="${c.value}" aria-label="${c.label}" title="${c.label}"><span class="sp-dot" style="background:${c.value};"></span></button>`
        ).join('')}
      </div>
      <button type="button" class="sp-tool-btn" id="sp-paper" title="切换白纸/透明底" aria-label="切换白纸或透明底">${icon('layers', 16)}</button>
      <button type="button" class="sp-tool-btn" id="sp-eraser" title="橡皮擦" aria-label="橡皮擦">${icon('eraser', 16)}</button>
      <button type="button" class="sp-tool-btn" id="sp-undo" title="撤回一步" aria-label="撤回一步">${icon('undo', 16)}</button>
      <button type="button" class="sp-tool-btn" id="sp-clear" title="清空画板" aria-label="清空画板">${icon('trash', 16)}</button>
      <button type="button" class="sp-tool-btn" id="sp-ai-grade" title="发给 AI 批改草稿" aria-label="发给 AI 批改草稿" style="color:var(--primary);">${icon('sparkles', 16)}</button>
      <button type="button" class="sp-close-btn" id="sp-close">${icon('x', 15)} 收起</button>
    </div>
  `;
  document.body.appendChild(overlay);

  canvas = overlay.querySelector('#scratchpad-canvas');
  ctx2d = canvas.getContext('2d');

  bindCanvasEvents();
  bindToolbarEvents();
  window.addEventListener('resize', () => {
    if (!overlay.classList.contains('hidden')) resizeCanvas();
  });
  return overlay;
}

function resizeCanvas() {
  if (!canvas || !ctx2d) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  redrawAll();
}

function drawStroke(st) {
  if (!ctx2d || !st.points.length) return;
  ctx2d.save();
  ctx2d.lineCap = 'round';
  ctx2d.lineJoin = 'round';
  if (st.tool === 'eraser') {
    ctx2d.globalCompositeOperation = 'destination-out';
    ctx2d.lineWidth = 22;
    ctx2d.strokeStyle = 'rgba(0,0,0,1)';
  } else {
    ctx2d.globalCompositeOperation = 'source-over';
    ctx2d.lineWidth = 2.6;
    ctx2d.strokeStyle = st.color;
  }

  ctx2d.beginPath();
  const pts = st.points;
  if (pts.length === 1) {
    ctx2d.arc(pts[0].x, pts[0].y, ctx2d.lineWidth / 2, 0, Math.PI * 2);
    ctx2d.fillStyle = st.tool === 'eraser' ? 'rgba(0,0,0,1)' : st.color;
    ctx2d.fill();
  } else {
    ctx2d.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx2d.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx2d.lineTo(last.x, last.y);
    ctx2d.stroke();
  }
  ctx2d.restore();
}

function redrawAll() {
  if (!ctx2d || !canvas) return;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.clearRect(0, 0, canvas.width, canvas.height);
  ctx2d.restore();
  strokes.forEach(drawStroke);
}

function getPt(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function bindCanvasEvents() {
  const preventDefaultOnly = (e) => {
    e.preventDefault();
  };

  // 彻底阻断 iOS Safari 长按放大镜、复制/全选菜单、双指缩放与回弹滚动
  canvas.addEventListener('touchstart', preventDefaultOnly, { passive: false });
  canvas.addEventListener('touchmove', preventDefaultOnly, { passive: false });
  overlay.addEventListener('selectstart', preventDefaultOnly);
  overlay.addEventListener('contextmenu', preventDefaultOnly);
  overlay.addEventListener('gesturestart', preventDefaultOnly);

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    window.getSelection?.()?.removeAllRanges?.();
    canvas.setPointerCapture?.(e.pointerId);
    drawing = true;
    currentStroke = {
      tool,
      color: getEffectiveInkColor(color),
      points: [getPt(e)]
    };
    strokes.push(currentStroke);
    drawStroke(currentStroke);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || !currentStroke) return;
    e.preventDefault();
    const pt = getPt(e);
    const prev = currentStroke.points[currentStroke.points.length - 1];
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.5) return;
    currentStroke.points.push(pt);
    redrawAll();
  });

  const endDraw = () => {
    drawing = false;
    currentStroke = null;
  };
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
}

function getEffectiveInkColor(raw) {
  const isDark = document.documentElement.dataset.theme === 'dark';
  if (isDark && raw === '#0F172A') return '#F8FAFC';
  if (isDark && raw === '#1D4ED8') return '#60A5FA';
  return raw;
}

function bindToolbarEvents() {
  const eraserBtn = overlay.querySelector('#sp-eraser');
  const colorBtns = overlay.querySelectorAll('[data-sp-color]');

  colorBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      tool = 'pen';
      color = btn.dataset.spColor;
      colorBtns.forEach((b) => b.classList.toggle('active', b === btn));
      eraserBtn.classList.remove('active');
    });
  });

  eraserBtn.addEventListener('click', () => {
    sfx.tap();
    tool = tool === 'eraser' ? 'pen' : 'eraser';
    eraserBtn.classList.toggle('active', tool === 'eraser');
    if (tool === 'eraser') colorBtns.forEach((b) => b.classList.remove('active'));
    else {
      colorBtns.forEach((b) => b.classList.toggle('active', b.dataset.spColor === color));
    }
  });

  overlay.querySelector('#sp-undo').addEventListener('click', () => {
    sfx.tap();
    if (strokes.length > 0) {
      strokes.pop();
      redrawAll();
    }
  });

  overlay.querySelector('#sp-clear').addEventListener('click', () => {
    sfx.tap();
    strokes = [];
    redrawAll();
  });

  overlay.querySelector('#sp-paper').addEventListener('click', () => {
    sfx.tap();
    paperMode = !paperMode;
    overlay.classList.toggle('paper-mode', paperMode);
    overlay.querySelector('#sp-paper').classList.toggle('active', paperMode);
    const hint = overlay.querySelector('#sp-hint');
    if (hint) hint.textContent = paperMode ? '白纸草稿模式 · 专心演算不重影' : '透明草稿纸 · 直接在题面上列算式';
  });

  overlay.querySelector('#sp-ai-grade').addEventListener('click', () => {
    sfx.tap();
    const imgUrl = exportScratchpadPng();
    closeScratchpad();
    if (typeof onAiGradeCallback === 'function') {
      onAiGradeCallback(imgUrl);
    } else if (typeof window.__openAiWithImage === 'function') {
      window.__openAiWithImage(imgUrl);
    }
  });

  overlay.querySelector('#sp-close').addEventListener('click', () => {
    sfx.tap();
    closeScratchpad();
  });
}

export function exportScratchpadPng() {
  if (!canvas) return null;
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext('2d');
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(canvas, 0, 0);
  return out.toDataURL('image/jpeg', 0.82);
}

export function openScratchpad(clearOld = false, { onAiGrade = null } = {}) {
  const el = ensureOverlay();
  onAiGradeCallback = onAiGrade;
  if (clearOld) strokes = [];
  window.getSelection?.()?.removeAllRanges?.();
  document.body.classList.add('scratchpad-active');
  el.classList.remove('hidden');
  resizeCanvas();
}

export function closeScratchpad() {
  if (!overlay) return;
  overlay.classList.add('hidden');
  document.body.classList.remove('scratchpad-active');
  drawing = false;
  currentStroke = null;
}

export function clearScratchpad() {
  strokes = [];
  redrawAll();
}
