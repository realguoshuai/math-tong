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
