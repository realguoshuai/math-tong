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
  return `<code>${escapeHtml(tex)}</code>`;
}

export function renderDisplayMath(tex) {
  return `<div class="math-display">${renderTex(tex, true)}</div>`;
}

/**
 * 将含行内 $...$ 公式与 **加粗** 的中文说明安全转为 HTML
 */
export function renderRichText(text) {
  if (!text) return '';
  const segments = String(text).split(/(\$[^$]+\$)/g);
  return segments
    .map((seg) => {
      if (seg.startsWith('$') && seg.endsWith('$') && seg.length > 2) {
        return `<span class="math-inline">${renderTex(seg.slice(1, -1), false)}</span>`;
      }
      return escapeHtml(seg).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    })
    .join('');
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
