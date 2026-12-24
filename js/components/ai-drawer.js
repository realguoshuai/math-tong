/**
 * 全局悬浮 AI 数学助教抽屉（v1.14.0：多轮苏格拉底对话 + 拍照/草稿纸看图批改 + 4 个快捷追问）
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

const QUICK_PROMPTS_IMAGE = [
  '帮我检查草稿纸哪一步算错了',
  '这张图里的题第一步怎么入手？',
  '用大白话分步讲讲这道题',
  '只给思路提示，先别直接给答案'
];

const QUICK_PROMPTS_FREE = [
  '一元二次不等式大于取两边怎么记？',
  '帮我用大白话讲讲导数和切线的关系',
  '独立性检验大题标准结论怎么写不扣分？',
  '椭圆和双曲线离心率公式总记混怎么办？'
];

function compressImageFile(file, maxEdge = 1024) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片格式暂不支持'));
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.fillStyle = '#FFFFFF';
        g.fillRect(0, 0, w, h);
        g.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function openAiDrawer({ context = null, initialImage = null, initialPrompt = '', ctx = null } = {}) {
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
  let pendingImage = initialImage || null;
  let draftInput = initialPrompt || '';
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
    if ((!clean && !pendingImage) || loading) return;
    sfx.tap();
    errorMsg = '';
    loading = true;
    const prevHistory = [...history];
    const attachedImg = pendingImage;
    const shownText = clean || '请帮我看看这张图（作业题/草稿）';
    history.push({ role: 'user', content: shownText, image: attachedImg });
    pendingImage = null;
    draftInput = '';
    render();

    try {
      const res = await askCoach({
        context,
        history: prevHistory,
        userQuestion: shownText,
        imageDataUrl: attachedImg
      });
      history.push({ role: 'assistant', content: res.message });
    } catch (err) {
      errorMsg = err.message || '请求失败，请检查网络或 AI 配置';
      history.pop();
      pendingImage = attachedImg;
    } finally {
      loading = false;
      render();
    }
  };

  const render = () => {
    const hasBound = Boolean(context && (context.q || context.stem));
    const quickList = pendingImage
      ? QUICK_PROMPTS_IMAGE
      : hasBound
        ? QUICK_PROMPTS_BOUND
        : QUICK_PROMPTS_FREE;

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="ai-drawer-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;line-height:1.2;">AI 数学助教 · 随时追问</div>
            <div class="section-hint">${hasBound ? '已自动带入当前题目与解析' : pendingImage ? '已附带图片 · 可直接看图解题或批改草稿' : '支持文字追问、拍作业题与草稿批改'}</div>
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
                 <p class="section-hint mt-8">支持 DeepSeek / 智谱视觉 GLM-4V（免费看图批改草稿）/ 通义视觉 Qwen-VL / Kimi。API Key 仅保存在本机，导出备份自动脱敏。</p>
                 ${pendingImage ? `<img src="${pendingImage}" alt="待批改草稿预览" class="ai-preview-thumb mt-8">` : ''}
                 <div class="btn-row mt-12">
                   <button type="button" class="btn btn-cta" id="ai-go-config">去「我的」一键配置 AI Key →</button>
                   <button type="button" class="btn btn-outline btn-block" id="ai-later">先继续离线刷题</button>
                 </div>
               </div>`
            : `<div class="card">
                 <div class="ai-msg-list" id="ai-msg-list">
                   ${history.length === 0
                     ? `<div class="ai-bubble assistant">你好！${pendingImage ? '我已经收到你的草稿/题目图片啦，点下方快捷按钮或直接发送即可开始看图批改！' : hasBound ? '我已经看懂上面这道题了，点下方快捷问题或拍照上传你的草稿，我来帮你找卡壳点。' : '可以把学校作业/卷子拍照发给我，或直接打字问卡壳的步骤！'}</div>`
                     : history
                         .map(
                           (m) => `
                             <div class="ai-bubble ${m.role}">
                               ${m.image ? `<img src="${m.image}" alt="题目或草稿截图" class="ai-msg-img">` : ''}
                               <div>${m.role === 'assistant' ? renderRichText(m.content) : escapeHtml(m.content)}</div>
                             </div>`
                         )
                         .join('')}
                   ${loading ? '<div class="ai-bubble assistant">正在仔细读图并整理大白话思路…</div>' : ''}
                 </div>

                 ${errorMsg ? `<div class="feedback-banner err mt-8">${escapeHtml(errorMsg)}</div>` : ''}

                 ${pendingImage
                   ? `<div class="ai-attach-bar mt-8">
                        <img src="${pendingImage}" alt="待发送图片" class="ai-attach-thumb">
                        <div style="flex:1;min-width:0;font-size:12.5px;color:var(--text-muted);">已附带图片（将随下一条消息发给视觉 AI）</div>
                        <button type="button" class="close-btn" id="ai-remove-img" style="width:28px;height:28px;" aria-label="移除图片">${icon('x', 14)}</button>
                      </div>`
                   : ''}

                 <div class="ai-quick-row">
                   ${quickList
                     .map((qText) => `<button type="button" class="ai-quick-pill" data-ai-quick="${escapeHtml(qText)}" ${loading ? 'disabled' : ''}>${escapeHtml(qText)}</button>`)
                     .join('')}
                 </div>

                 <div style="display:flex;gap:8px;align-items:center;">
                   <button type="button" class="icon-btn" id="ai-pick-img" title="拍照或选择题目/草稿图片" aria-label="拍照或选图" ${loading ? 'disabled' : ''}>
                     ${icon('camera', 17)}
                   </button>
                   <input type="file" id="ai-img-file" accept="image/*" class="hidden">
                   <input id="ai-drawer-input" class="field-input" type="text" value="${escapeHtml(draftInput)}" placeholder="${pendingImage ? '补充一句想问的，或直接点发送…' : hasBound ? '问这道题的任何一步…' : '输入数学题，或点左侧相机拍卷子…'}" ${loading ? 'disabled' : ''}>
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
    root.querySelector('#ai-remove-img')?.addEventListener('click', () => {
      sfx.tap();
      pendingImage = null;
      render();
    });

    const fileInp = root.querySelector('#ai-img-file');
    root.querySelector('#ai-pick-img')?.addEventListener('click', () => {
      sfx.tap();
      fileInp?.click();
    });
    fileInp?.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      try {
        pendingImage = await compressImageFile(f, 1024);
        errorMsg = '';
        render();
      } catch (err) {
        errorMsg = err.message || '图片处理失败';
        render();
      } finally {
        fileInp.value = '';
      }
    });

    root.querySelectorAll('[data-ai-quick]').forEach((btn) => {
      btn.addEventListener('click', () => sendQuestion(btn.dataset.aiQuick));
    });

    const inputEl = root.querySelector('#ai-drawer-input');
    inputEl?.addEventListener('input', () => {
      draftInput = inputEl.value;
    });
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
