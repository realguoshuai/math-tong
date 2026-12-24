/**
 * 每周提分战报图（纯 Canvas 导出高清 PNG · v1.14.0）
 * 可一键下载或长按保存发给家长/自己打卡，零外部依赖
 */

import { store } from '../store.js';
import { icon } from './icons.js';
import { sfx } from './sfx.js';

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderWeeklyPosterDataUrl(state, summary) {
  const W = 750;
  const H = 1040;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  // 背景柔和浅蓝渐变
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#EFF6FF');
  grad.addColorStop(0.55, '#F8FAFC');
  grad.addColorStop(1, '#ECFDF5');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // 顶部品牌抬头
  g.fillStyle = '#2563EB';
  drawRoundRect(g, 48, 48, 56, 56, 16);
  g.fill();
  g.fillStyle = '#FFFFFF';
  g.font = '800 32px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('Σ', 76, 87);

  g.textAlign = 'left';
  g.fillStyle = '#0F172A';
  g.font = '800 30px system-ui, -apple-system, sans-serif';
  g.fillText('数学通 · 本周提分战报', 120, 74);
  g.fillStyle = '#64748B';
  g.font = '600 18px system-ui, sans-serif';
  const dateStr = new Date().toISOString().slice(0, 10);
  g.fillText(`${state.activeLearner?.name || '同学A'} · 河南新高考（人教A版） · ${dateStr}`, 120, 102);

  // 核心保底分白卡
  g.fillStyle = '#FFFFFF';
  drawRoundRect(g, 48, 134, W - 96, 230, 28);
  g.fill();
  g.strokeStyle = '#E2E8F0';
  g.lineWidth = 2;
  g.stroke();

  // 环形保底分
  const cx = 164;
  const cy = 249;
  const r = 68;
  g.strokeStyle = '#E2E8F0';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.stroke();

  const ratio = Math.max(0.08, Math.min(1, summary.score / summary.target));
  g.strokeStyle = '#2563EB';
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
  g.stroke();

  g.fillStyle = '#0F172A';
  g.font = '800 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(String(summary.score), cx, cy + 10);
  g.fillStyle = '#64748B';
  g.font = '600 15px system-ui, sans-serif';
  g.fillText(`保底/${summary.target}分`, cx, cy + 34);

  g.textAlign = 'left';
  g.fillStyle = '#2563EB';
  g.font = '700 18px system-ui, sans-serif';
  g.fillText('当前实战评估', 274, 198);
  g.fillStyle = '#0F172A';
  g.font = '800 28px system-ui, sans-serif';
  const headline = summary.score >= 95 ? '基础盘已稳，向中档高分冲刺！' : '稳扎稳打筑地基，每天都在涨分！';
  g.fillText(headline, 274, 240);
  g.fillStyle = '#475569';
  g.font = '600 20px system-ui, sans-serif';
  g.fillText(`已连续打卡 ${state.streak?.count || 0} 天 · 保分真题拿稳 ${summary.realSolved}/30 题`, 274, 286);
  g.fillStyle = '#10B981';
  g.font = '700 18px system-ui, sans-serif';
  const revSum = store.getReviewSummary();
  g.fillText(`遗忘曲线保护中：${revSum.totalScheduled} 项核心考点`, 274, 326);

  // 2×2 战绩数据卡
  const wrongLeft =
    Object.values(state.problemRecords || {}).filter((x) => x?.wrongActive).length +
    Object.values(state.drillRecords || {}).filter((x) => x?.wrongActive).length;
  const kpis = [
    { label: '数形微课通关', val: `${summary.juniorLessonsDone + summary.highschoolLessonsDone} / 30 节`, color: '#2563EB' },
    { label: '弹珠吃星物理关', val: `${summary.marblesDone} / 6 关`, color: '#10B981' },
    { label: '阶梯熟练度最高', val: `${summary.bestSmartScore} / 100 分`, color: '#F59E0B' },
    { label: '15分保分冲刺最高', val: `${state.sprintBest?.score || 0} / 41 分`, color: '#E11D48' }
  ];

  kpis.forEach((k, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 48 + col * 336;
    const by = 392 + row * 124;
    g.fillStyle = '#FFFFFF';
    drawRoundRect(g, bx, by, 318, 106, 22);
    g.fill();
    g.strokeStyle = '#E2E8F0';
    g.lineWidth = 1.5;
    g.stroke();

    g.fillStyle = '#64748B';
    g.font = '600 18px system-ui, sans-serif';
    g.fillText(k.label, bx + 24, by + 40);
    g.fillStyle = k.color;
    g.font = '800 30px system-ui, sans-serif';
    g.fillText(k.val, bx + 24, by + 82);
  });

  // 4 维摸底进度或错题清理总结卡
  g.fillStyle = '#FFFFFF';
  drawRoundRect(g, 48, 650, W - 96, 260, 26);
  g.fill();
  g.strokeStyle = '#E2E8F0';
  g.stroke();

  g.fillStyle = '#0F172A';
  g.font = '800 22px system-ui, sans-serif';
  const diag = state.diagnostic;
  g.fillText(diag ? '入学 4 维能力雷达' : '错题清零与筑基进度', 76, 696);

  const bars = diag?.dimStats?.length
    ? diag.dimStats.map((d) => ({ label: d.label, pct: d.pct }))
    : [
        { label: '初中数形地基微课', pct: Math.round((summary.juniorLessonsDone / 14) * 100) },
        { label: '高中核心微课通关', pct: Math.round((summary.highschoolLessonsDone / 16) * 100) },
        { label: '新高考Ⅰ卷保分真题', pct: Math.round((summary.realSolved / 30) * 100) },
        { label: '当前待消错题 Boss', pct: wrongLeft === 0 ? 100 : Math.max(15, 100 - wrongLeft * 12) }
      ];

  bars.forEach((b, i) => {
    const y = 736 + i * 42;
    g.fillStyle = '#334155';
    g.font = '600 17px system-ui, sans-serif';
    g.fillText(b.label, 76, y);
    g.textAlign = 'right';
    g.fillStyle = '#2563EB';
    g.fillText(`${b.pct}%`, W - 76, y);
    g.textAlign = 'left';

    g.fillStyle = '#E2E8F0';
    drawRoundRect(g, 76, y + 8, W - 152, 12, 6);
    g.fill();
    g.fillStyle = b.pct >= 80 ? '#10B981' : '#2563EB';
    drawRoundRect(g, 76, y + 8, Math.max(16, ((W - 152) * b.pct) / 100), 12, 6);
    g.fill();
  });

  // 底部鼓励寄语
  g.fillStyle = '#64748B';
  g.font = '600 17px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('「数学不是看会的，是算会的」· 数学通 math-tong 纯净筑基助手', W / 2, 976);

  return c.toDataURL('image/png');
}

export function openWeeklyCardModal({ ctx } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  const state = store.getState();
  const summary = store.computeBaseScore();
  const imgUrl = renderWeeklyPosterDataUrl(state, summary);

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
  };

  root.innerHTML = `
    <div class="challenge-shell">
      <div class="challenge-top">
        <button type="button" class="close-btn" id="wc-close" aria-label="关闭">${icon('x', 18)}</button>
        <div style="flex:1;min-width:0;">
          <div style="font-size:15px;font-weight:700;">本周提分战报卡片</div>
          <div class="section-hint">一键下载 PNG 或长按图片保存发给家长打卡</div>
        </div>
      </div>

      <div class="challenge-stage">
        <div class="card card-compact" style="text-align:center;">
          <img src="${imgUrl}" alt="本周提分战报" style="width:100%;border-radius:14px;border:1px solid var(--border);display:block;">
          <div class="btn-row mt-12">
            <button type="button" class="btn btn-cta" id="wc-download">${icon('download', 16)} 保存高清战报图片（PNG）</button>
          </div>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#wc-close')?.addEventListener('click', () => { sfx.tap(); close(); });
  root.querySelector('#wc-download')?.addEventListener('click', () => {
    sfx.correct();
    const a = document.createElement('a');
    a.href = imgUrl;
    a.download = `math-tong-weekly-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    ctx?.toast?.('战报图片已保存（iOS 也可直接长按上方图片存相册）');
  });
}
