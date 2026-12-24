/**
 * 错题一键导出 A4 纸质打印卷 / PDF（v1.14.0）
 * 前页纯题干 + 充足手写留白区，尾页独立分页附标准答案与解析（纯 CSS @media print，零外部依赖）
 */

import { getChapterMeta } from '../data-loader.js';
import { escapeHtml, hydratePendingMath, renderRichText } from '../math-render.js';
import { getImageDataUrl } from '../media-db.js';
import { CAUSE_MAP } from '../store.js';
import { icon } from './icons.js';
import { sfx } from './sfx.js';

const OPT_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

function buildAnswerSummary(item) {
  const raw = item.raw || {};
  if (item.kind === 'custom') {
    return {
      ans: raw.answer || '（未填答案，请核对笔记）',
      exp: raw.note || '',
      tip: ''
    };
  }
  if (item.kind === 'scaffold') {
    return {
      ans: raw.step3_solve?.answer || '',
      exp: (raw.step3_solve?.steps || []).join('；'),
      tip: raw.step3_solve?.checkTip || ''
    };
  }
  if (raw.type === 1 && typeof raw.ans === 'number') {
    return {
      ans: `${OPT_KEYS[raw.ans] || ''}（${raw.opts?.[raw.ans] || ''}）`,
      exp: raw.exp || '',
      tip: raw.tip || ''
    };
  }
  if (raw.type === 2 && Array.isArray(raw.ans)) {
    return {
      ans: raw.ans.map((i) => OPT_KEYS[i]).join(''),
      exp: raw.exp || '',
      tip: raw.tip || ''
    };
  }
  if (raw.type === 3) {
    return {
      ans: raw.ansDisplay || '',
      exp: raw.exp || '',
      tip: raw.tip || ''
    };
  }
  return {
    ans: raw.ans || '',
    exp: (raw.steps || []).join('；') || raw.exp || '',
    tip: raw.tip || ''
  };
}

export async function openWrongPrintSheet({ wrongItems = [], learnerName = '同学A' } = {}) {
  let root = document.getElementById('print-sheet-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-sheet-root';
    root.className = 'challenge-overlay print-sheet-overlay';
    root.style.zIndex = '88';
    document.body.appendChild(root);
  }

  let includeAnswers = true;
  const items = wrongItems.slice(0, 20);
  const photoMap = new Map();
  await Promise.all(
    items
      .filter((it) => it.kind === 'custom' && it.raw?.hasImage)
      .map(async (it) => {
        const url = await getImageDataUrl(it.id);
        if (url) photoMap.set(it.id, url);
      })
  );
  const dateStr = new Date().toISOString().slice(0, 10);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.body.classList.add('printing-sheet-open');
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.classList.remove('printing-sheet-open');
    document.body.style.overflow = prevOverflow;
  };

  const render = () => {
    const qBlocks = items
      .map((item, i) => {
        const raw = item.raw || {};
        const ch = getChapterMeta(item.chapterId);
        const cm = CAUSE_MAP[item.cause] || { label: '错题巩固' };
        const qText = item.kind === 'scaffold' ? `${raw.title}：${raw.stem}` : item.kind === 'custom' ? raw.title : (raw.q || item.title);
        const photoUrl = photoMap.get(item.id);
        const photoHtml = photoUrl
          ? `<img src="${photoUrl}" alt="校内错题图" style="max-width:100%;max-height:240px;object-fit:contain;margin-top:6px;border-radius:6px;border:1px solid #CBD5E1;display:block;">`
          : '';
        const optsHtml = Array.isArray(raw.opts) && raw.opts.length
          ? `<div class="print-opts">${raw.opts.map((o, k) => `<span><strong>${OPT_KEYS[k]}.</strong> ${renderRichText(o)}</span>`).join('')}</div>`
          : '';
        const spaceHeight = raw.type === 4 || item.kind === 'scaffold' || item.kind === 'custom' ? 130 : 62;
        return `
          <div class="print-q-item">
            <div class="print-q-meta">第 ${i + 1} 题 · ${escapeHtml(ch?.name || raw.book || '高中数学')} · 原错因：${escapeHtml(cm.label)}</div>
            <div class="print-q-stem">${renderRichText(qText)}</div>
            ${photoHtml}
            ${optsHtml}
            <div class="print-work-space" style="min-height:${spaceHeight}px;"></div>
          </div>`;
      })
      .join('');

    const aBlocks = items
      .map((item, i) => {
        const info = buildAnswerSummary(item);
        return `
          <div class="print-ans-item">
            <div><strong>第 ${i + 1} 题答案：</strong>${renderRichText(info.ans)}</div>
            ${info.exp ? `<div class="print-ans-exp">解析：${renderRichText(info.exp)}</div>` : ''}
            ${info.tip ? `<div class="print-ans-tip">防错提醒：${renderRichText(info.tip)}</div>` : ''}
          </div>`;
      })
      .join('');

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top no-print">
          <button type="button" class="close-btn" id="ps-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;">A4 错题打印卷预览</div>
            <div class="section-hint">共 ${items.length} 道错题 · 手机可直接「打印 → 存为 PDF」</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="ps-print" style="min-height:34px;">
            ${icon('printer', 15)} 打印/存PDF
          </button>
        </div>

        <div class="no-print" style="max-width:680px;width:100%;margin:0 auto 10px;padding:0 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;">
            <input type="checkbox" id="ps-toggle-ans" ${includeAnswers ? 'checked' : ''} style="width:16px;height:16px;">
            尾页附带独立「参考答案与解析页」
          </label>
          <span class="section-hint">建议用笔限时重做</span>
        </div>

        <div class="challenge-body">
          <div class="print-paper" id="ps-paper">
            <header class="print-header">
              <h1>数学通 · 个人错题急救卷（河南新高考）</h1>
              <div class="print-header-meta">
                <span>姓名：${escapeHtml(learnerName)}</span>
                <span>日期：${dateStr}</span>
                <span>题量：${items.length} 题</span>
                <span>复盘得分：____ / ${items.length}</span>
              </div>
            </header>

            <section class="print-section">
              ${items.length ? qBlocks : '<div class="empty-state">当前没有待清错题，太棒了！</div>'}
            </section>

            ${includeAnswers && items.length
              ? `<section class="print-section print-page-break">
                   <h2 class="print-ans-title">参考答案与防错解析（做完再翻页核对）</h2>
                   ${aBlocks}
                 </section>`
              : ''}
          </div>
        </div>
      </div>
    `;

    hydratePendingMath(root);

    root.querySelector('#ps-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#ps-toggle-ans')?.addEventListener('change', (e) => {
      includeAnswers = Boolean(e.target.checked);
      render();
    });
    root.querySelector('#ps-print')?.addEventListener('click', () => {
      sfx.tap();
      window.print();
    });
  };

  render();
}
