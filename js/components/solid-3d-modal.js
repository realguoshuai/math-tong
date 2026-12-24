/**
 * 立体几何 3D 可旋转空间建系实验室（v1.14.0）
 * 零 Three.js 纯数学 3D 透视投影：单指旋转正方体/长方体/正四棱锥，点顶点亮 (x,y,z) 坐标与法向量演示
 */

import { escapeHtml, hydratePendingMath, renderRichText } from '../math-render.js';
import { icon } from './icons.js';
import { sfx } from './sfx.js';

export const SOLID_MODELS = [
  {
    id: 'cube',
    title: '正方体建系（棱长 2）',
    tag: '高考必会 · 以 D 为原点',
    origin: [0, 0, 0],
    center: [1, 1, 1],
    axisLen: 2.9,
    summary: '以 $D(0,0,0)$ 为原点，$DA$ 为 $x$ 轴、$DC$ 为 $y$ 轴、$DD_1$ 为 $z$ 轴。点任意顶点看 $(x,y,z)$ 坐标怎么一秒读出来！',
    vectorNote: '体对角线 $\\overrightarrow{BD_1} = (-2, -2, 2)$，平面 $A_1BD$ 的法向量可取 $\\vec{n} = (1, 1, -1)$，两者共线故 $BD_1 \\perp$ 平面 $A_1BD$！',
    vertices: [
      { id: 'D', p: [0, 0, 0], tip: '原点：三轴交点 $(0,0,0)$' },
      { id: 'A', p: [2, 0, 0], tip: '沿 $x$ 轴走 $2$ 格：$(2,0,0)$' },
      { id: 'B', p: [2, 2, 0], tip: '$x$ 走 $2$、$y$ 走 $2$、高度 $0$：$(2,2,0)$' },
      { id: 'C', p: [0, 2, 0], tip: '沿 $y$ 轴走 $2$ 格：$(0,2,0)$' },
      { id: 'D₁', p: [0, 0, 2], tip: '从原点竖直向上走 $2$ 格：$(0,0,2)$' },
      { id: 'A₁', p: [2, 0, 2], tip: '在 $A$ 正上方高 $2$：$(2,0,2)$' },
      { id: 'B₁', p: [2, 2, 2], tip: '在 $B$ 正上方高 $2$：$(2,2,2)$' },
      { id: 'C₁', p: [0, 2, 2], tip: '在 $C$ 正上方高 $2$：$(0,2,2)$' }
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ],
    highlightEdges: [[2, 4], [5, 2], [5, 0], [0, 2]]
  },
  {
    id: 'cuboid',
    title: '长方体建系（2×3×2）',
    tag: '防错专练 · 别标反 x 与 y',
    origin: [0, 0, 0],
    center: [1, 1.5, 1],
    axisLen: 3.6,
    summary: '注意三棱不等长：$DA=2$（$x$ 轴）、$DC=3$（$y$ 轴）、$DD_1=2$（$z$ 轴）。先定 $x$ 再定 $y$ 最后看高度 $z$！',
    vectorNote: '中点 $M$ 位于 $B_1C_1$ 中点，坐标为 $(1, 3, 2)$；斜向量 $\\overrightarrow{DM} = (1, 3, 2)$，模长 $|\\overrightarrow{DM}| = \\sqrt{1+9+4} = \\sqrt{14}$。',
    vertices: [
      { id: 'D', p: [0, 0, 0], tip: '原点 $(0,0,0)$' },
      { id: 'A', p: [2, 0, 0], tip: '$x$ 轴方向棱长 $2$：$(2,0,0)$' },
      { id: 'B', p: [2, 3, 0], tip: '$x=2, y=3, z=0$：$(2,3,0)$' },
      { id: 'C', p: [0, 3, 0], tip: '$y$ 轴方向棱长 $3$：$(0,3,0)$' },
      { id: 'D₁', p: [0, 0, 2], tip: '$z$ 轴高度 $2$：$(0,0,2)$' },
      { id: 'A₁', p: [2, 0, 2], tip: '$A$ 正上方：$(2,0,2)$' },
      { id: 'B₁', p: [2, 3, 2], tip: '$B$ 正上方：$(2,3,2)$' },
      { id: 'C₁', p: [0, 3, 2], tip: '$C$ 正上方：$(0,3,2)$' },
      { id: 'M', p: [1, 3, 2], tip: '$B_1C_1$ 中点：取两端平均 $(1,3,2)$' }
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ],
    highlightEdges: [[0, 8], [1, 8]]
  },
  {
    id: 'pyramid',
    title: '正四棱锥（底 2 高 2）',
    tag: '新高考高频 · 中心 O 建系',
    origin: [0, 0, 0],
    center: [0, 0, 0.7],
    axisLen: 2.6,
    summary: '正四棱锥以底面正方形中心 $O(0,0,0)$ 为原点，对角线或平行底边为 $x,y$ 轴、高 $OP$ 为 $z$ 轴，坐标最对称！',
    vectorNote: '顶点 $P(0,0,2)$，底面法向量 $\\vec{n}=(0,0,1)$；侧棱 $\\overrightarrow{PA}=(1,-1,-2)$，线面角正弦 $\\sin\\theta = \\frac{|\\overrightarrow{PA}\\cdot\\vec{n}|}{|\\overrightarrow{PA}||\\vec{n}|} = \\frac{2}{\\sqrt{6}} = \\frac{\\sqrt{6}}{3}$！',
    vertices: [
      { id: 'O', p: [0, 0, 0], tip: '底面中心原点 $(0,0,0)$' },
      { id: 'A', p: [1, -1, 0], tip: '底面第 4 象限角：$(1,-1,0)$' },
      { id: 'B', p: [1, 1, 0], tip: '底面第 1 象限角：$(1,1,0)$' },
      { id: 'C', p: [-1, 1, 0], tip: '底面第 2 象限角：$(-1,1,0)$' },
      { id: 'D', p: [-1, -1, 0], tip: '底面第 3 象限角：$(-1,-1,0)$' },
      { id: 'P', p: [0, 0, 2], tip: '棱锥顶点在 $z$ 轴上：$(0,0,2)$' }
    ],
    edges: [
      [1, 2], [2, 3], [3, 4], [4, 1],
      [5, 1], [5, 2], [5, 3], [5, 4]
    ],
    highlightEdges: [[0, 5], [5, 1], [0, 1]]
  }
];

/**
 * 纯数学 3D 透视投影（右手系：x 向前左，y 向右，z 竖直向上）
 */
export function project3D(pt, center, yaw, pitch, scale, cx, cy) {
  const dx = pt[0] - center[0];
  const dy = pt[1] - center[1];
  const dz = pt[2] - center[2];

  // 绕 z 轴水平旋转 yaw
  const cyaw = Math.cos(yaw);
  const syaw = Math.sin(yaw);
  const rx = dx * cyaw - dy * syaw;
  const ry = dx * syaw + dy * cyaw;

  // 绕水平轴俯仰 pitch（把数学右手系映射到屏幕：sx 水平，sy 竖直向上，depth 远离相机）
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const sx = ry;
  const sy = dz * cp - rx * sp;
  const depth = dz * sp + rx * cp;

  const camDist = 9.0;
  const persp = camDist / Math.max(2.5, camDist - depth);
  return {
    x: cx + sx * scale * persp,
    y: cy - sy * scale * persp,
    depth
  };
}

export function openSolid3DModal({ onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  let modelIdx = 0;
  let yaw = 0.62;
  let pitch = 0.42;
  let selectedVertex = 0;
  let showVectors = true;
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
    const m = SOLID_MODELS[modelIdx];
    const vInfo = m.vertices[selectedVertex] || m.vertices[0];

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="s3d-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;line-height:1.2;">立体几何 3D 建系实验室</div>
            <div class="section-hint">拖动旋转模型 · 点顶点读空间坐标</div>
          </div>
          <span class="badge badge-primary">15分大题</span>
        </div>

        <div class="segment-bar" style="margin-bottom:10px;">
          ${SOLID_MODELS.map((item, i) => `
            <button type="button" class="chapter-chip ${i === modelIdx ? 'active' : ''}" data-s3d-model="${i}">
              ${escapeHtml(item.title)}
            </button>`).join('')}
        </div>

        <div class="challenge-stage">
          <div class="card card-compact">
            <div class="section-head" style="margin-bottom:6px;">
              <span class="badge badge-primary">${escapeHtml(m.tag)}</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="inline-action-link" id="s3d-toggle-vec">${showVectors ? '隐藏辅助线' : '显示辅助线'}</button>
                <button type="button" class="inline-action-link" id="s3d-reset">重置视角</button>
              </div>
            </div>

            <div class="ms-canvas-wrap">
              <canvas id="s3d-canvas" class="ms-canvas" style="height:260px;"></canvas>
            </div>

            <div class="feedback-banner ok mt-8" id="s3d-vertex-box">
              <strong>当前选中点 ${escapeHtml(vInfo.id)}（${vInfo.p.join(', ')}）：</strong>
              <span>${renderRichText(vInfo.tip)}</span>
            </div>

            <div class="learner-chip-row mt-8">
              ${m.vertices.map((v, i) => `
                <button type="button" class="learner-chip ${i === selectedVertex ? 'active' : ''}" data-s3d-v="${i}">
                  ${escapeHtml(v.id)}(${v.p.join(',')})
                </button>`).join('')}
            </div>

            <div class="detail-stack">
              <div class="detail-item">
                <div class="info-box-title">建系口诀</div>
                <div>${renderRichText(m.summary)}</div>
              </div>
              <div class="detail-item">
                <div class="info-box-title">高考向量实战演示</div>
                <div>${renderRichText(m.vectorNote)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    hydratePendingMath(root);

    const canvas = root.querySelector('#s3d-canvas');
    const ctx2d = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(280, canvas.clientWidth || 330);
    const cssH = 260;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx2d.scale(dpr, dpr);

    const draw = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      ctx2d.fillStyle = dark ? '#0F172A' : '#FAFCFF';
      ctx2d.fillRect(0, 0, cssW, cssH);

      const cx = cssW / 2;
      const cy = cssH / 2 + 12;
      const scale = Math.min(cssW, cssH) * 0.24;
      const proj = (pt) => project3D(pt, m.center, yaw, pitch, scale, cx, cy);

      // 1. 空间坐标轴 (x红, y绿, z蓝)
      const o = proj(m.origin);
      const axes = [
        { end: [m.origin[0] + m.axisLen, m.origin[1], m.origin[2]], color: '#EF4444', label: 'x' },
        { end: [m.origin[0], m.origin[1] + m.axisLen, m.origin[2]], color: '#10B981', label: 'y' },
        { end: [m.origin[0], m.origin[1], m.origin[2] + m.axisLen], color: '#3B82F6', label: 'z' }
      ];
      axes.forEach((ax) => {
        const ep = proj(ax.end);
        ctx2d.strokeStyle = ax.color;
        ctx2d.lineWidth = 1.8;
        ctx2d.beginPath();
        ctx2d.moveTo(o.x, o.y);
        ctx2d.lineTo(ep.x, ep.y);
        ctx2d.stroke();
        ctx2d.fillStyle = ax.color;
        ctx2d.font = '700 13px system-ui, sans-serif';
        ctx2d.fillText(ax.label, ep.x + 5, ep.y + 4);
      });

      const projectedVerts = m.vertices.map((v) => ({ ...v, sp: proj(v.p) }));

      // 2. 几何体棱线
      ctx2d.strokeStyle = dark ? '#94A3B8' : '#334155';
      ctx2d.lineWidth = 2;
      m.edges.forEach(([a, b]) => {
        const pa = projectedVerts[a].sp;
        const pb = projectedVerts[b].sp;
        ctx2d.beginPath();
        ctx2d.moveTo(pa.x, pa.y);
        ctx2d.lineTo(pb.x, pb.y);
        ctx2d.stroke();
      });

      // 3. 辅助向量/高线/截面边
      if (showVectors && m.highlightEdges) {
        ctx2d.save();
        ctx2d.strokeStyle = '#F59E0B';
        ctx2d.lineWidth = 2.6;
        ctx2d.setLineDash([6, 4]);
        m.highlightEdges.forEach(([a, b]) => {
          const pa = projectedVerts[a].sp;
          const pb = projectedVerts[b].sp;
          ctx2d.beginPath();
          ctx2d.moveTo(pa.x, pa.y);
          ctx2d.lineTo(pb.x, pb.y);
          ctx2d.stroke();
        });
        ctx2d.restore();
      }

      // 4. 顶点与标签
      projectedVerts.forEach((v, i) => {
        const isSel = i === selectedVertex;
        ctx2d.fillStyle = isSel ? '#F59E0B' : (dark ? '#60A5FA' : '#2563EB');
        ctx2d.beginPath();
        ctx2d.arc(v.sp.x, v.sp.y, isSel ? 7 : 4.5, 0, Math.PI * 2);
        ctx2d.fill();
        if (isSel) {
          ctx2d.strokeStyle = '#FFFFFF';
          ctx2d.lineWidth = 2;
          ctx2d.stroke();
        }
        ctx2d.fillStyle = isSel ? '#D97706' : (dark ? '#E2E8F0' : '#0F172A');
        ctx2d.font = isSel ? '700 13px system-ui, sans-serif' : '600 11.5px system-ui, sans-serif';
        ctx2d.fillText(v.id, v.sp.x + 7, v.sp.y - 6);
      });
    };

    draw();

    const onDown = (e) => {
      e.preventDefault();
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e) => {
      if (!dragging) return;
      e.preventDefault();
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      yaw += dx * 0.012;
      pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * 0.01));
      draw();
    };
    const onUp = () => { dragging = false; };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    root.querySelector('#s3d-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#s3d-reset')?.addEventListener('click', () => {
      sfx.tap();
      yaw = 0.62;
      pitch = 0.42;
      draw();
    });
    root.querySelector('#s3d-toggle-vec')?.addEventListener('click', () => {
      sfx.tap();
      showVectors = !showVectors;
      render();
    });
    root.querySelectorAll('[data-s3d-model]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        modelIdx = Number(btn.dataset.s3dModel);
        selectedVertex = 0;
        yaw = 0.62;
        pitch = 0.42;
        render();
      });
    });
    root.querySelectorAll('[data-s3d-v]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        selectedVertex = Number(btn.dataset.s3dV);
        render();
      });
    });
  };

  render();
}
