/**
 * 数学公式渲染工具（基于本地 KaTeX，零外网依赖）
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderTex(tex, displayMode = false) {
  if (!tex) return '';
  if (window.katex) {
    try {
      return window.katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: false
      });
    } catch {
      return `<code>${escapeHtml(tex)}</code>`;
    }
  }
  return `<code class="katex-pending" data-katex-tex="${escapeHtml(tex)}" data-katex-display="${displayMode ? '1' : '0'}">${escapeHtml(tex)}</code>`;
}

export function hydratePendingMath(root = document) {
  if (!window.katex) return;
  root.querySelectorAll('code.katex-pending[data-katex-tex]').forEach((el) => {
    const tex = el.getAttribute('data-katex-tex');
    const displayMode = el.getAttribute('data-katex-display') === '1';
    try {
      const span = document.createElement('span');
      span.innerHTML = window.katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: false
      });
      el.replaceWith(span.firstElementChild || span);
    } catch {
      el.classList.remove('katex-pending');
    }
  });
}

export function renderDisplayMath(tex) {
  let formatted = tex;
  if (formatted && formatted.length > 55 && !formatted.includes('\\\\') && /;\s*\\quad/.test(formatted)) {
    formatted = `\\begin{gathered}${formatted.replace(/;\s*\\quad/g, ' \\\\[6pt] ')}\\end{gathered}`;
  }
  return `<div class="math-display">${renderTex(formatted, true)}</div>`;
}

/**
 * 将含行内 $...$ 公式与 **加粗** 的中文说明安全转为 HTML
 * 先以占位符保护行内公式，再解析跨公式 **加粗**，彻底避免裸露星号且零误伤公式内 *（如 \mathbb{N}^*）
 */
export function renderRichText(text) {
  if (!text) return '';
  const mathSlots = [];
  const masked = String(text).replace(/\$[^$]+\$/g, (seg) => {
    const idx = mathSlots.length;
    mathSlots.push(`<span class="math-inline">${renderTex(seg.slice(1, -1), false)}</span>`);
    return `\u0000MATH${idx}\u0000`;
  });
  const escaped = escapeHtml(masked).replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  return escaped.replace(/\u0000MATH(\d+)\u0000/g, (_, i) => mathSlots[Number(i)] || '');
}

/**
 * 校验公式拼积木答案：支持有序、完全无序（unordered）与对称并列三项（symmetric: [A, sep, B]）
 */
export function checkFormulaPuzzle(puzzle, pickedTexts) {
  const answer = puzzle?.answer || [];
  if (!Array.isArray(pickedTexts) || pickedTexts.length !== answer.length) return false;
  if (pickedTexts.every((t, i) => t === answer[i])) return true;
  if (puzzle.unordered) {
    const a = [...answer].sort();
    const b = [...pickedTexts].sort();
    return a.every((t, i) => t === b[i]);
  }
  if (puzzle.symmetric && answer.length === 3) {
    return pickedTexts[1] === answer[1] && pickedTexts[0] === answer[2] && pickedTexts[2] === answer[0];
  }
  return false;
}
