/**
 * 校内拍照错题录入与回炉详情弹窗（本机 IndexedDB 存图 · v1.15.0）
 * 照片 100% 留在本机浏览器 IndexedDB（不传服务器、不占 5MB localStorage 配额）
 * 无缝接入错题 Boss 2 格血条、遗忘曲线回炉、A4 打印卷与视觉 AI 一键看图讲解
 */

import { getCatalog, getChapterMeta } from '../data-loader.js';
import { escapeHtml, hydratePendingMath, renderRichText } from '../math-render.js';
import { compressPhotoToJpeg, deleteImageDataUrl, getImageDataUrl, saveImageDataUrl } from '../media-db.js';
import { CAUSE_MAP, ERROR_CAUSES, store } from '../store.js';
import { icon } from './icons.js';
import { burstConfetti, sfx } from './sfx.js';

export async function openPhotoWrongModal({ ctx = null, viewId = null, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  const catalog = getCatalog();
  const chapters = (catalog?.grades || [])
    .filter((g) => g.id !== 'g3')
    .flatMap((g) => g.chapters.map((ch) => ({ id: ch.id, label: `${ch.book || g.label} · ${ch.name}` })));

  let pendingPhotoUrl = null;
  let titleVal = '';
  let chapterVal = chapters[0]?.id || 'g1-ch1';
  let causeVal = 'no_idea';
  let answerVal = '';
  let noteVal = '';
  let errMsg = '';
  let saving = false;

  // 详情查看态
  let loadedPhotoUrl = null;
  let revealAnswer = false;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  if (viewId) {
    loadedPhotoUrl = await getImageDataUrl(viewId);
  }

  const renderDetail = () => {
    const item = (store.getState().customWrongs || []).find((x) => x.id === viewId);
    if (!item) {
      close();
      return;
    }
    const ch = getChapterMeta(item.chapterId);
    const cm = CAUSE_MAP[item.cause] || { label: '校内错题' };
    const hp = !item.wrongActive ? 0 : (item.consecutiveCorrect === 1 ? 1 : 2);

    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="pw-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;line-height:1.2;">校内错题 Boss 回炉</div>
            <div class="section-hint">照片仅存本机 IndexedDB · 连对 2 次 KO</div>
          </div>
          <span class="hp-hearts">
            <span class="hp-heart ${hp < 1 ? 'lost' : ''}">${icon('heartFill', 16)}</span>
            <span class="hp-heart ${hp < 2 ? 'lost' : ''}">${icon('heartFill', 16)}</span>
          </span>
        </div>

        <div class="challenge-stage">
          <div class="card">
            <div class="section-head">
              <span class="badge badge-primary">${escapeHtml(ch?.name || '校内错题')}</span>
              <span class="badge badge-warn">${escapeHtml(cm.label)}</span>
            </div>
            <h3 class="section-title mt-8">${renderRichText(item.title)}</h3>

            ${loadedPhotoUrl
              ? `<img src="${loadedPhotoUrl}" alt="校内错题照片" style="width:100%;border-radius:12px;border:1px solid var(--border);margin-top:10px;display:block;">`
              : item.hasImage
                ? '<div class="info-box mt-8">本地图片记录暂未找到（可能被浏览器清理）</div>'
                : ''}

            ${item.answer || item.note
              ? `<div class="mt-12">
                   ${!revealAnswer
                     ? '<button type="button" class="btn btn-soft btn-block btn-sm" id="pw-reveal">先自己重做，再展开我的笔记/答案 ›</button>'
                     : `<div class="detail-stack">
                          ${item.answer ? `<div class="detail-item"><div class="info-box-title">记录答案</div>${renderRichText(item.answer)}</div>` : ''}
                          ${item.note ? `<div class="detail-item"><div class="info-box-title">思路笔记 / 易错点</div>${renderRichText(item.note)}</div>` : ''}
                        </div>`}
                 </div>`
              : ''}

            <div class="judge-grid mt-12">
              <button type="button" class="btn btn-ok-cta" id="pw-hit-right">${icon('check', 16)} 独立重做对了</button>
              <button type="button" class="btn btn-danger-cta" id="pw-hit-wrong">${icon('x', 16)} 还是卡壳</button>
            </div>

            <div class="btn-row mt-12">
              ${loadedPhotoUrl
                ? `<button type="button" class="btn btn-soft btn-sm" id="pw-ask-ai">${icon('sparkles', 14)} 发给 AI 看图讲</button>`
                : ''}
              <button type="button" class="btn btn-outline btn-sm" id="pw-delete" style="color:var(--err-text);">${icon('trash', 14)} 删除此错题</button>
            </div>
          </div>
        </div>
      </div>
    `;

    hydratePendingMath(root);
    root.querySelector('#pw-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#pw-reveal')?.addEventListener('click', () => { sfx.tap(); revealAnswer = true; renderDetail(); });
    root.querySelector('#pw-hit-right')?.addEventListener('click', () => {
      const res = store.recordCustomWrongAttempt(item.id, true);
      if (res?.cleared) {
        sfx.ko();
        burstConfetti();
        ctx?.toast?.('KO！校内错题连对 2 次，已彻底移出错题 Boss！');
        close();
      } else {
        sfx.correct();
        ctx?.toast?.('打掉 1 格血！明天再来重做 1 次即可彻底 KO');
        renderDetail();
      }
    });
    root.querySelector('#pw-hit-wrong')?.addEventListener('click', () => {
      sfx.wrong();
      store.recordCustomWrongAttempt(item.id, false);
      ctx?.toast?.('保持 2 格血，已排进明天遗忘曲线优先回炉');
      renderDetail();
    });
    root.querySelector('#pw-ask-ai')?.addEventListener('click', () => {
      sfx.tap();
      ctx?.openAiDrawer?.({
        initialImage: loadedPhotoUrl,
        initialPrompt: `这是我拍的校内错题「${item.title}」，请用大白话分步告诉我第一步思路和防错点。`
      });
    });
    root.querySelector('#pw-delete')?.addEventListener('click', async () => {
      if (!window.confirm('确定删除这道校内拍照错题及本地照片吗？')) return;
      await deleteImageDataUrl(item.id);
      store.deleteCustomWrong(item.id);
      sfx.tap();
      ctx?.toast?.('已删除该校内错题');
      close();
    });
  };

  const renderCreate = () => {
    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="pw-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <div style="font-size:15px;font-weight:700;line-height:1.2;">拍校内错题 · 入错题 Boss 本</div>
            <div class="section-hint">照片 100% 存本机 IndexedDB，不传服务器</div>
          </div>
        </div>

        <div class="challenge-stage">
          <div class="card">
            <div class="list-stack">
              <div>
                <div class="field-label">1. 拍下试卷/作业错题（选填，也可纯文字录入）</div>
                <input type="file" id="pw-file" accept="image/*" class="hidden">
                ${pendingPhotoUrl
                  ? `<div style="position:relative;">
                       <img src="${pendingPhotoUrl}" alt="错题预览" style="width:100%;max-height:220px;object-fit:contain;border-radius:12px;border:1px solid var(--border);background:var(--surface-muted);">
                       <div class="btn-row mt-8">
                         <button type="button" class="btn btn-soft btn-sm" id="pw-pick-photo">${icon('camera', 14)} 重拍/换图</button>
                         <button type="button" class="btn btn-outline btn-sm" id="pw-clear-photo">移除照片</button>
                       </div>
                     </div>`
                  : `<button type="button" class="btn btn-soft btn-block" id="pw-pick-photo" style="min-height:54px;">
                       ${icon('camera', 18)} 拍照 / 从相册选择错题照片
                     </button>`}
              </div>

              <div>
                <label class="field-label" for="pw-title">2. 错题标题 / 来源（如：月考第12题 · 导数极值）</label>
                <input id="pw-title" class="field-input" type="text" placeholder="写一句方便复习识别的标题…" value="${escapeHtml(titleVal)}">
              </div>

              <div>
                <label class="field-label" for="pw-chapter">3. 归属章节（人教A版）</label>
                <select id="pw-chapter" class="field-input">
                  ${chapters.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === chapterVal ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
                </select>
              </div>

              <div>
                <div class="field-label">4. 错因归类</div>
                <div class="learner-chip-row">
                  ${ERROR_CAUSES.map((c) => `
                    <button type="button" class="learner-chip ${c.id === causeVal ? 'active' : ''}" data-pw-cause="${c.id}">
                      ${escapeHtml(c.label)}
                    </button>`).join('')}
                </div>
              </div>

              <div>
                <label class="field-label" for="pw-answer">5. 标准答案（选填）</label>
                <input id="pw-answer" class="field-input" type="text" placeholder="如：B 或 4√2" value="${escapeHtml(answerVal)}">
              </div>

              <div>
                <label class="field-label" for="pw-note">6. 卡壳点 / 老师讲的关键一步（选填）</label>
                <input id="pw-note" class="field-input" type="text" placeholder="如：忘记讨论空集 / 定义域漏了 x>0" value="${escapeHtml(noteVal)}">
              </div>

              ${errMsg ? `<div class="feedback-banner err">${escapeHtml(errMsg)}</div>` : ''}

              <button type="button" class="btn btn-cta" id="pw-save" ${saving ? 'disabled' : ''}>
                ${icon('checkCircle', 17)} ${saving ? '正在压缩存入本机…' : '存入本机错题 Boss 本（自动进遗忘曲线）'}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#pw-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    const fileInp = root.querySelector('#pw-file');
    root.querySelector('#pw-pick-photo')?.addEventListener('click', () => { sfx.tap(); fileInp?.click(); });
    root.querySelector('#pw-clear-photo')?.addEventListener('click', () => { sfx.tap(); pendingPhotoUrl = null; renderCreate(); });
    fileInp?.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      try {
        pendingPhotoUrl = await compressPhotoToJpeg(f, 1080, 0.78);
        errMsg = '';
        renderCreate();
      } catch (e) {
        errMsg = e.message || '图片压缩失败';
        renderCreate();
      } finally {
        fileInp.value = '';
      }
    });

    root.querySelector('#pw-title')?.addEventListener('input', (e) => { titleVal = e.target.value; });
    root.querySelector('#pw-chapter')?.addEventListener('change', (e) => { chapterVal = e.target.value; });
    root.querySelector('#pw-answer')?.addEventListener('input', (e) => { answerVal = e.target.value; });
    root.querySelector('#pw-note')?.addEventListener('input', (e) => { noteVal = e.target.value; });
    root.querySelectorAll('[data-pw-cause]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.tap();
        causeVal = btn.dataset.pwCause;
        renderCreate();
      });
    });

    root.querySelector('#pw-save')?.addEventListener('click', async () => {
      const cleanTitle = titleVal.trim() || (pendingPhotoUrl ? `校内拍照错题 (${new Date().toISOString().slice(5, 10)})` : '');
      if (!cleanTitle && !pendingPhotoUrl) {
        errMsg = '请至少拍一张错题照片，或填写错题标题';
        renderCreate();
        return;
      }
      saving = true;
      errMsg = '';
      renderCreate();
      try {
        const id = `cw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        if (pendingPhotoUrl) {
          await saveImageDataUrl(id, pendingPhotoUrl);
        }
        store.addCustomWrong({
          id,
          title: cleanTitle,
          chapterId: chapterVal,
          cause: causeVal,
          answer: answerVal,
          note: noteVal,
          hasImage: Boolean(pendingPhotoUrl)
        });
        sfx.correct();
        ctx?.toast?.('已存入本机错题 Boss 本（支持 A4 打印与遗忘曲线回炉）');
        close();
      } catch (e) {
        saving = false;
        errMsg = e.message || '保存失败';
        renderCreate();
      }
    });
  };

  if (viewId) renderDetail();
  else renderCreate();
}
