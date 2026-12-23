/**
 * 3 分钟入学摸底体检（v1.10.0）：8 道阶梯诊断题横跨 4 大维度，生成专属补洞微课清单
 */

import { escapeHtml, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { openScratchpad } from './scratchpad.js';
import { burstConfetti, sfx } from './sfx.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];

export const DIAGNOSTIC_DIMS = [
  { id: 'junior', label: '初中代数几何地基', targetLesson: 'jl-cross-rect' },
  { id: 'g1_func', label: '高一集合、不等式与函数', targetLesson: 'hl-quad-ineq' },
  { id: 'g1_vec', label: '高一复数、向量与三角', targetLesson: 'hl-complex-plane' },
  { id: 'g2_core', label: '高二圆锥曲线、数列与概率', targetLesson: 'hl-hyperbola-asym' }
];

export const DIAGNOSTIC_ITEMS = [
  {
    id: 'diag-1',
    dim: 'junior',
    tag: '初中地基 · 十字相乘',
    q: '把二次三项式 $x^2 - 5x + 6$ 因式分解，结果是（　　）',
    opts: ['$(x - 2)(x - 3)$', '$(x + 2)(x + 3)$', '$(x - 1)(x - 6)$', '$(x + 1)(x - 6)$'],
    ans: 0,
    fixKind: 'junior',
    fixId: 'jl-cross-rect',
    fixTitle: '初中微课：十字相乘拼长方形'
  },
  {
    id: 'diag-2',
    dim: 'junior',
    tag: '初中地基 · 不等式变号',
    q: '解不等式 $-2x + 4 > 0$，正确的解集是（　　）',
    opts: ['$x > 2$', '$x < 2$', '$x > -2$', '$x < -2$'],
    ans: 1,
    fixKind: 'junior',
    fixId: 'jl-ineq-mirror',
    fixTitle: '初中微课：数轴镜像与不等式变号'
  },
  {
    id: 'diag-3',
    dim: 'g1_func',
    tag: '高一筑基 · 集合交集',
    q: '已知 $A = \\{-1, 0, 1, 2\\}$，$B = \\{x \\mid x^2 - x - 2 \\le 0\\}$，则 $A \\cap B$ 中元素有几个？（　　）',
    opts: ['$2$ 个', '$3$ 个', '$4$ 个', '$1$ 个'],
    ans: 2,
    fixKind: 'hs',
    fixId: 'hl-quad-ineq',
    fixTitle: '高一微课：一元二次不等式草图机'
  },
  {
    id: 'diag-4',
    dim: 'g1_func',
    tag: '高一筑基 · 奇偶函数',
    q: '已知 $f(x)$ 是定义在 $\\mathbb{R}$ 上的奇函数，且 $f(3) = -4$，则 $f(-3) + f(0) =$（　　）',
    opts: ['$-4$', '$0$', '$4$', '$8$'],
    ans: 2,
    fixKind: 'hs',
    fixId: 'hl-parity-fold',
    fixTitle: '高一微课：函数奇偶性与镜像折纸'
  },
  {
    id: 'diag-5',
    dim: 'g1_vec',
    tag: '高考第 2 题 · 复数虚部',
    q: '复数 $z = (2 - 3i)i$ 的虚部为（　　）',
    opts: ['$3$', '$-3$', '$2$', '$2i$'],
    ans: 2,
    fixKind: 'hs',
    fixId: 'hl-complex-plane',
    fixTitle: '高一微课：复平面与乘 $i$ 旋转实验'
  },
  {
    id: 'diag-6',
    dim: 'g1_vec',
    tag: '高考第 3 题 · 向量垂直',
    q: '已知向量 $\\vec{a} = (1, -2)$，$\\vec{b} = (4, m)$，若 $\\vec{a} \\perp \\vec{b}$，则 $m =$（　　）',
    opts: ['$-2$', '$2$', '$-8$', '$8$'],
    ans: 1,
    fixKind: 'hs',
    fixId: 'hl-vector-dot',
    fixTitle: '高一微课：平面向量投影与垂直判据'
  },
  {
    id: 'diag-7',
    dim: 'g2_core',
    tag: '高二核心 · 双曲线离心率',
    q: '双曲线 $\\frac{x^2}{9} - \\frac{y^2}{16} = 1$ 的离心率 $e =$（　　）',
    opts: ['$\\frac{4}{3}$', '$\\frac{5}{4}$', '$\\frac{5}{3}$', '$\\frac{3}{5}$'],
    ans: 2,
    fixKind: 'hs',
    fixId: 'hl-hyperbola-asym',
    fixTitle: '高三微课：双曲线渐近线开口与离心率'
  },
  {
    id: 'diag-8',
    dim: 'g2_core',
    tag: '高二核心 · 正态分布对称',
    q: '若 $X \\sim N(100, \\sigma^2)$ 且 $P(X > 115) = 0.15$，则 $P(85 \\le X \\le 115) =$（　　）',
    opts: ['$0.35$', '$0.70$', '$0.85$', '$0.30$'],
    ans: 1,
    fixKind: 'hs',
    fixId: 'hl-normal-bell',
    fixTitle: '高二微课：正态分布钟形曲线与 $3\\sigma$ 区间'
  }
];

function evaluateDiagnostic(answers) {
  const dimStats = DIAGNOSTIC_DIMS.map((d) => {
    const items = DIAGNOSTIC_ITEMS.filter((it) => it.dim === d.id);
    const right = items.filter((it) => answers[it.id] === it.ans).length;
    return { id: d.id, label: d.label, right, total: items.length, pct: Math.round((right / items.length) * 100) };
  });

  const totalRight = dimStats.reduce((s, x) => s + x.right, 0);
  const weakFixes = [];
  const seenFix = new Set();
  for (const item of DIAGNOSTIC_ITEMS) {
    if (answers[item.id] !== item.ans && !seenFix.has(item.fixId)) {
      seenFix.add(item.fixId);
      weakFixes.push({
        dim: item.dim,
        kind: item.fixKind,
        id: item.fixId,
        title: item.fixTitle,
        tag: item.tag
      });
    }
  }

  let level = '地基急需加固（预计 55–70 分段）';
  let summary = '先花 2–3 天把下面标出的初中与高一微课摸通，分数很快能跨过 85 分门槛。';
  if (totalRight >= 7) {
    level = '基础较稳（预计 95–110 分保分段）';
    summary = '地基扎实！直接进「15 分钟保分冲刺」和「2023–2025 高考真题」提速拿稳分。';
  } else if (totalRight >= 4) {
    level = '有局部断层（预计 75–95 分爬坡段）';
    summary = '核心概念大半能懂，但个别模块存在丢分漏洞，按下方补洞顺序逐一击破最省时。';
  }

  return {
    totalRight,
    totalCount: DIAGNOSTIC_ITEMS.length,
    dimStats,
    weakFixes,
    level,
    summary,
    completedAt: Date.now()
  };
}

export function openDiagnosticModal({ ctx, viewReportOnly = false, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  const existing = store.getState().diagnostic;
  let step = viewReportOnly && existing ? 'report' : 'quiz';
  let idx = 0;
  const answers = {};
  let report = existing || null;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  const render = () => {
    if (step === 'report' && report) {
      root.innerHTML = `
        <div class="challenge-shell">
          <div class="challenge-top">
            <button type="button" class="close-btn" id="diag-close" aria-label="关闭">${icon('x', 18)}</button>
            <div style="flex:1;min-width:0;">
              <span class="badge badge-primary">基础体检报告</span>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="diag-retest" style="min-height:32px;padding:4px 10px;">重新体检</button>
          </div>
          <div class="challenge-body">
            <div class="card">
              <div class="section-head">
                <h2 class="section-title">${escapeHtml(report.level)}</h2>
                <span class="badge ${report.totalRight >= 6 ? 'badge-ok' : 'badge-warn'} num">${report.totalRight}/${report.totalCount} 题答对</span>
              </div>
              <p class="section-hint" style="margin-top:0;">${escapeHtml(report.summary)}</p>
              <div class="list-stack mt-12">
                ${report.dimStats
                  .map(
                    (d) => `
                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:12.5px;">
                      <span>${escapeHtml(d.label)}</span>
                      <span class="muted num">${d.right}/${d.total} (${d.pct}%)</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width:${Math.max(8, d.pct)}%;background:${d.pct === 100 ? 'var(--ok-text)' : d.pct >= 50 ? 'var(--primary)' : 'var(--err-text)'};"></div>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="card">
              <div class="section-head">
                <h3 class="section-title">你的专属优先补洞清单</h3>
                <span class="section-hint">${report.weakFixes.length ? `${report.weakFixes.length} 项待补` : '零漏洞'}</span>
              </div>
              ${report.weakFixes.length === 0
                ? `<div class="feedback-banner ok">8 题全对！地基已经很稳，直接去练 2023–2025 新高考Ⅰ卷真题或 15 分钟限时冲刺吧。</div>
                   <button type="button" class="btn btn-cta mt-12" id="diag-go-real">${icon('trophy', 16)} 直达新高考Ⅰ卷保分真题</button>`
                : `<div class="group-card">
                     ${report.weakFixes
                       .map(
                         (f, i) => `
                       <button type="button" class="group-row" data-diag-fix-kind="${f.kind}" data-diag-fix-id="${escapeHtml(f.id)}">
                         <span class="row-ic ${f.kind === 'junior' ? 'ic-amber' : 'ic-blue'} num" style="font-weight:700;">${i + 1}</span>
                         <div class="row-body">
                           <div class="row-title">${renderRichText(f.title.replace(/^[^：]+：/, ''))}</div>
                           <div class="row-sub">${escapeHtml(f.tag)} · 2 分钟动手摸透</div>
                         </div>
                         <span class="badge badge-primary">去补洞 ›</span>
                       </button>`
                       )
                       .join('')}
                   </div>`}
            </div>
          </div>
        </div>
      `;

      root.querySelector('#diag-close')?.addEventListener('click', () => { sfx.tap(); close(); });
      root.querySelector('#diag-retest')?.addEventListener('click', () => {
        sfx.tap();
        idx = 0;
        Object.keys(answers).forEach((k) => delete answers[k]);
        step = 'quiz';
        render();
      });
      root.querySelector('#diag-go-real')?.addEventListener('click', () => {
        sfx.tap();
        close();
        ctx?.navigate('problems', { gradeId: 'g3', track: 'real' });
      });
      root.querySelectorAll('[data-diag-fix-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.tap();
          const { diagFixKind, diagFixId } = btn.dataset;
          close();
          if (diagFixKind === 'junior') ctx?.openJuniorLesson(diagFixId);
          else ctx?.openHighschoolLesson(diagFixId);
        });
      });
      return;
    }

    const item = DIAGNOSTIC_ITEMS[idx];
    const pct = Math.round(((idx + 1) / DIAGNOSTIC_ITEMS.length) * 100);
    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="diag-close" aria-label="关闭">${icon('x', 18)}</button>
          <div class="challenge-bar-wrap"><div class="challenge-bar-fill" style="width:${pct}%;"></div></div>
          <span class="section-hint num">${idx + 1}/${DIAGNOSTIC_ITEMS.length}</span>
          <button type="button" class="top-pill-btn" id="diag-scratch" style="height:32px;padding:0 10px;">${icon('pen', 13)} 草稿纸</button>
        </div>
        <div class="challenge-body">
          <div class="card">
            <div class="section-head">
              <span class="badge badge-primary">${icon('activity', 13)} 3 分钟基础摸底体检</span>
              <span class="badge badge-muted">${escapeHtml(item.tag)}</span>
            </div>
            <p class="section-hint" style="margin-top:0;">不会就直觉选或跳过，如实作答才能生成最准的补洞路线。</p>
            <div style="font-size:15.5px;line-height:1.75;margin-top:10px;">${renderRichText(item.q)}</div>
            <div class="opt-list">
              ${item.opts
                .map((opt, i) => `<button type="button" class="opt-btn" data-diag-pick="${i}"><span class="opt-key">${OPT_KEYS[i]}</span><span>${renderRichText(opt)}</span></button>`)
                .join('')}
            </div>
            <div class="btn-row mt-12">
              <button type="button" class="btn btn-outline btn-sm" id="diag-skip">这题不会，直接跳过 →</button>
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#diag-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#diag-scratch')?.addEventListener('click', () => { sfx.tap(); openScratchpad(); });

    const advance = (choice) => {
      answers[item.id] = choice;
      if (idx < DIAGNOSTIC_ITEMS.length - 1) {
        idx += 1;
        render();
      } else {
        report = evaluateDiagnostic(answers);
        store.saveDiagnostic(report);
        sfx.victory();
        if (report.totalRight >= 6) burstConfetti();
        step = 'report';
        render();
      }
    };

    root.querySelectorAll('[data-diag-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        advance(Number(btn.dataset.diagPick));
      });
    });

    root.querySelector('#diag-skip')?.addEventListener('click', () => {
      sfx.tap();
      advance(-1);
    });
  };

  render();
}
