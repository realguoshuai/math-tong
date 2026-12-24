/**
 * 全局悬浮 AI 数学助教抽屉（v1.13.0）
 * 随时携带当前题干/解析多轮追问 + 4 个一键快捷追问胶囊 + 自由输入校内作业题
 */

import { askCoach, isAiReady } from '../ai-coach.js';
import { escapeHtml, hydratePendingMath, renderRichText } from '../math-render.js';
import { icon } from './icons.js';
import { sfx } from './sfx.js';

const QUICK_PROMPTS_BOUND = [
  '第一步怎么想到用这个方法？',
  '解析里这步变形怎么来的？',
  '有更简单的画图或特值法吗？',
  '帮我出 1 道同类型更简单的题'
];

const QUICK_PROMPTS_FREE = [
  '一元二次不等式大于取两边怎么记？',
  '帮我用大白话讲讲导数和切线的关系',
  '独立性检验大题标准结论怎么写不扣分？',
  '椭圆和双曲线离心率公式总记混怎么办？'
];

export function openAiDrawer({ context = null, ctx = null } = {}) {
  let root = document.getElementById('ai-drawer-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'ai-drawer-root';
    root.className = 'challenge-overlay';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'AI 数学助教');
    root.style.zIndex = '85';
    document.body.appendChild(root);
  }

  const ready = isAiReady();
  const history = [];
  let loading = false;
  let errorMsg = '';
  const prevOverflow = document.body.style.overflow;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = prevOverflow;
  };

  const sendQuestion = async (text) => {
    const clean = String(text || '').trim();
    if (!clean || loading) return;
    sfx.tap();
    errorMsg = '';
    loading = true;
    const prevHistory = [...history];
    history.push({ role: 'user', content: clean });
    render();

    try {
      const res = await askCoach({ context, history: prevHistory, userQuestion: clean });
      history.push({ role: 'assistant', content: res.message });
    } catch (err) {
      errorMsg = err.message || '请求失败，请检查网络或 AI 配置';
      history.pop();
    } finally {
      loading = false;
      render();
    }
  };

  const render = () => {
    const hasBound = Boolean(context && (context.q || context.stem));
    const quickList = hasBound ? QUICK_PROMPTS_BOUND : QUICK_PROMPTS_FREE;

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="ai-drawer-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;line-height:1.2;">AI 数学助教 · 随时追问</div>
            <div class="section-hint">${hasBound ? '已自动带入当前题目与解析' : '自由提问 · 可输入校内作业题'}</div>
          </div>
          ${history.length
            ? `<button type="button" class="top-pill-btn" id="ai-clear-chat" style="height:30px;padding:0 9px;">${icon('trash', 13)} 清空</button>`
            : `<span class="badge ${ready ? 'badge-ok' : 'badge-muted'}">${ready ? '已连接' : '未配置'}</span>`}
        </div>

        <div class="challenge-stage">
          ${hasBound
            ? `<div class="card card-compact" style="margin-bottom:10px;">
                 <div class="section-head" style="margin-bottom:4px;">
                   <span class="badge badge-primary">当前关联题目</span>
                   ${context.topic ? `<span class="badge badge-muted">${escapeHtml(context.topic)}</span>` : ''}
                 </div>
                 <div style="font-size:13.5px;line-height:1.6;">${renderRichText(context.q || context.stem)}</div>
               </div>`
            : ''}

          ${!ready
            ? `<div class="card" style="text-align:center;">
                 <div style="width:52px;height:52px;border-radius:16px;margin:0 auto 12px;background:var(--primary-soft);color:var(--primary);display:flex;align-items:center;justify-content:center;">
                   ${icon('sparkles', 26)}
                 </div>
                 <h3 class="section-title" style="font-size:17px;">1 分钟接入你的专属 AI 数学老师</h3>
                 <p class="section-hint mt-8">支持 DeepSeek / 通义千问 / 智谱 GLM / Kimi 等 OpenAI 兼容接口。API Key 仅保存在你的本机浏览器中，导出备份时自动脱敏不泄露。</p>
                 <div class="btn-row mt-12">
                   <button type="button" class="btn btn-cta" id="ai-go-config">去「我的」一键配置 AI Key →</button>
                   <button type="button" class="btn btn-outline btn-block" id="ai-later">先继续离线刷题</button>
                 </div>
               </div>`
            : `<div class="card">
                 <div class="ai-msg-list" id="ai-msg-list">
                   ${history.length === 0
                     ? `<div class="ai-bubble assistant">你好！${hasBound ? '我已经看懂上面这道题了，点下方快捷问题或直接告诉我你卡在哪一步。' : '可以把学校作业/卷子上卡壳的数学题直接发给我，我用最简单的大白话带你找第一步思路！'}</div>`
                     : history
                         .map(
                           (m) => `<div class="ai-bubble ${m.role}">${m.role === 'assistant' ? renderRichText(m.content) : escapeHtml(m.content)}</div>`
                         )
                         .join('')}
                   ${loading ? '<div class="ai-bubble assistant">正在用大白话整理思路…</div>' : ''}
                 </div>

                 ${errorMsg ? `<div class="feedback-banner err mt-8">${escapeHtml(errorMsg)}</div>` : ''}

                 <div class="ai-quick-row">
                   ${quickList
                     .map((qText) => `<button type="button" class="ai-quick-pill" data-ai-quick="${escapeHtml(qText)}" ${loading ? 'disabled' : ''}>${escapeHtml(qText)}</button>`)
                     .join('')}
                 </div>

                 <div style="display:flex;gap:8px;align-items:center;">
                   <input id="ai-drawer-input" class="field-input" type="text" placeholder="${hasBound ? '问这道题的任何一步…' : '输入数学题或困惑…'}" ${loading ? 'disabled' : ''}>
                   <button type="button" class="btn btn-primary btn-sm" id="ai-drawer-send" style="flex-shrink:0;min-height:44px;padding:0 16px;" ${loading ? 'disabled' : ''}>
                     ${loading ? '思考中' : '发送'}
                   </button>
                 </div>
               </div>`}
        </div>
      </div>
    `;

    hydratePendingMath(root);
    const listEl = root.querySelector('#ai-msg-list');
    if (listEl) listEl.scrollTop = listEl.scrollHeight;

    root.querySelector('#ai-drawer-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#ai-later')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#ai-go-config')?.addEventListener('click', () => {
      sfx.tap();
      close();
      ctx?.navigate?.('profile', { focusAi: true });
    });
    root.querySelector('#ai-clear-chat')?.addEventListener('click', () => {
      sfx.tap();
      history.length = 0;
      errorMsg = '';
      render();
    });

    root.querySelectorAll('[data-ai-quick]').forEach((btn) => {
      btn.addEventListener('click', () => sendQuestion(btn.dataset.aiQuick));
    });

    const inputEl = root.querySelector('#ai-drawer-input');
    root.querySelector('#ai-drawer-send')?.addEventListener('click', () => {
      sendQuestion(inputEl?.value || '');
    });
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendQuestion(inputEl.value);
      }
    });
  };

  render();
}
