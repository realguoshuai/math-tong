/**
 * 纯前端零 eval 数学表达式等价判分引擎 + 手机快捷符号键盘（v1.13.0）
 * 支持：整数/小数/分数、根式(4√2=sqrt(32))、对数(ln2)、复数(5-5i=-5i+5)、
 *      无序集合({2,4}={4,2})、含参代数式(a+1=1+a)、等价直线方程(x+y-2=0 <=> y=-x+2)
 */

const FUNCS = new Set(['sqrt', 'ln', 'lg', 'log', 'sin', 'cos', 'tan', 'abs']);
const RESERVED_CONSTS = new Set(['pi', 'e', 'i']);
const PROBE_POOL = [1.37, -2.19, 3.71, 0.63, 4.91];

function cAdd(a, b) { return { re: a.re + b.re, im: a.im + b.im }; }
function cSub(a, b) { return { re: a.re - b.re, im: a.im - b.im }; }
function cMul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }
function cDiv(a, b) {
  const den = b.re * b.re + b.im * b.im;
  if (den < 1e-14) return null;
  return { re: (a.re * b.re + a.im * b.im) / den, im: (a.im * b.re - a.re * b.im) / den };
}
function cPow(a, b) {
  if (Math.abs(b.im) > 1e-9) return null;
  if (Math.abs(a.im) < 1e-9) {
    if (a.re < 0 && Math.abs(b.re - Math.round(b.re)) > 1e-9) return null;
    const val = Math.pow(a.re, b.re);
    return Number.isFinite(val) ? { re: val, im: 0 } : null;
  }
  const n = Math.round(b.re);
  if (Math.abs(b.re - n) > 1e-9 || Math.abs(n) > 16) return null;
  let res = { re: 1, im: 0 };
  let base = a;
  let exp = Math.abs(n);
  while (exp > 0) {
    if (exp & 1) res = cMul(res, base);
    base = cMul(base, base);
    exp >>= 1;
  }
  return n < 0 ? cDiv({ re: 1, im: 0 }, res) : res;
}
function cClose(a, b, tol = 1e-5) {
  return Boolean(a && b) && Math.hypot(a.re - b.re, a.im - b.im) <= tol;
}

function replaceLatexFrac(str) {
  let s = str;
  for (let guard = 0; guard < 12; guard++) {
    const idx = s.indexOf('\\frac{');
    if (idx < 0) break;
    let p = idx + 6;
    let depth = 1;
    while (p < s.length && depth > 0) {
      if (s[p] === '{') depth++;
      else if (s[p] === '}') depth--;
      p++;
    }
    if (depth !== 0 || s[p] !== '{') break;
    const num = s.slice(idx + 6, p - 1);
    let q = p + 1;
    depth = 1;
    while (q < s.length && depth > 0) {
      if (s[q] === '{') depth++;
      else if (s[q] === '}') depth--;
      q++;
    }
    if (depth !== 0) break;
    const den = s.slice(p + 1, q - 1);
    s = `${s.slice(0, idx)}((${num})/(${den}))${s.slice(q)}`;
  }
  return s;
}

function replaceLatexSqrt(str) {
  let s = str;
  for (let guard = 0; guard < 12; guard++) {
    const idx = s.indexOf('\\sqrt{');
    if (idx < 0) break;
    let p = idx + 6;
    let depth = 1;
    while (p < s.length && depth > 0) {
      if (s[p] === '{') depth++;
      else if (s[p] === '}') depth--;
      p++;
    }
    if (depth !== 0) break;
    const inner = s.slice(idx + 6, p - 1);
    s = `${s.slice(0, idx)}sqrt(${inner})${s.slice(p)}`;
  }
  return s;
}

const SUP_MAP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

function replaceAbsBars(str) {
  if (!str.includes('|')) return str;
  const openParensDepth = [];
  let parenDepth = 0;
  let out = '';
  let prevKind = 'start';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') {
      parenDepth += 1;
      out += ch;
      prevKind = 'open';
    } else if (ch === ')') {
      if (openParensDepth.length && openParensDepth[openParensDepth.length - 1] === parenDepth) {
        return str;
      }
      parenDepth = Math.max(0, parenDepth - 1);
      out += ch;
      prevKind = 'val';
    } else if (ch === '|') {
      const canClose = openParensDepth.length > 0 && openParensDepth[openParensDepth.length - 1] === parenDepth && prevKind === 'val';
      if (canClose) {
        openParensDepth.pop();
        out += ')';
        prevKind = 'val';
      } else {
        openParensDepth.push(parenDepth);
        out += 'abs(';
        prevKind = 'open';
      }
    } else {
      out += ch;
      prevKind = /[0-9a-zA-Z.]/.test(ch) ? 'val' : 'op';
    }
  }
  return openParensDepth.length === 0 ? out : str;
}

export function normalizeMathStr(raw) {
  let s = String(raw || '').trim();
  // 全角转半角 + 常见中文符号统一
  s = s.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  s = s
    .replace(/\$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\(?:lvert|rvert|vert)\b/g, '|')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/\\cdot|\\times|×|·/g, '*')
    .replace(/\\div|÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/，/g, ',')
    .replace(/°|\^\\circ|\^\{\\circ\}/g, '')
    .replace(/π|\\pi/g, 'pi')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (seq) => {
      const digits = Array.from(seq).map((c) => SUP_MAP[c]).join('');
      return digits.length > 1 ? `^(${digits})` : `^${digits}`;
    });

  s = replaceLatexFrac(s);
  s = replaceLatexSqrt(s);

  s = s
    .replace(/\\(ln|lg|log|sin|cos|tan|abs)\b/g, '$1')
    .replace(/√\s*\(([^)]+)\)/g, 'sqrt($1)')
    .replace(/√\s*([0-9]+(?:\.[0-9]+)?|[a-zA-Z])/g, 'sqrt($1)')
    .replace(/\b(ln|lg|log|sin|cos|tan|sqrt)\s+([0-9]+(?:\.[0-9]+)?|[a-zA-Z])\b/g, '$1($2)')
    .replace(/\b(ln|lg|log|sin|cos|tan|sqrt)([0-9]+(?:\.[0-9]+)?)\b/g, '$1($2)')
    .replace(/\s+/g, '');

  s = replaceAbsBars(s);

  return s;
}

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) num += expr[i++];
      if ((num.match(/\./g) || []).length > 1 || num === '.') return null;
      tokens.push({ t: 'num', v: Number(num) });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let word = '';
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) word += expr[i++];
      const low = word.toLowerCase();
      if (FUNCS.has(low)) {
        tokens.push({ t: 'fn', v: low });
      } else if (low === 'pi') {
        tokens.push({ t: 'const', v: 'pi' });
      } else {
        // 拆成逐字母变量/常量（如 2xy, 5i, ab）
        for (const c of low) {
          tokens.push({ t: RESERVED_CONSTS.has(c) ? 'const' : 'var', v: c });
        }
      }
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    return null;
  }
  return tokens;
}

function parseExpression(expr) {
  const tokens = tokenize(expr);
  if (!tokens || !tokens.length) return null;
  let pos = 0;
  const vars = new Set();

  const peek = () => tokens[pos] || null;
  const next = () => tokens[pos++] || null;

  const canStartImplicitMul = (tok) =>
    tok && (tok.t === 'num' || tok.t === 'var' || tok.t === 'const' || tok.t === 'fn' || (tok.t === 'op' && tok.v === '('));

  function parseAddSub() {
    let left = parseMulDiv();
    if (!left) return null;
    while (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = next().v;
      const right = parseMulDiv();
      if (!right) return null;
      left = { type: 'bin', op, left, right };
    }
    return left;
  }

  function parseMulDiv() {
    let left = parseUnary();
    if (!left) return null;
    while (true) {
      const tok = peek();
      if (tok?.t === 'op' && (tok.v === '*' || tok.v === '/')) {
        const op = next().v;
        const right = parseUnary();
        if (!right) return null;
        left = { type: 'bin', op, left, right };
      } else if (canStartImplicitMul(tok)) {
        const right = parseUnary();
        if (!right) return null;
        left = { type: 'bin', op: '*', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = next().v;
      const arg = parseUnary();
      if (!arg) return null;
      return op === '-' ? { type: 'neg', arg } : arg;
    }
    return parsePower();
  }

  function parsePower() {
    let base = parsePrimary();
    if (!base) return null;
    if (peek()?.t === 'op' && peek().v === '^') {
      next();
      const exp = parseUnary();
      if (!exp) return null;
      base = { type: 'pow', base, exp };
    }
    return base;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return null;
    if (tok.t === 'num') {
      next();
      return { type: 'num', v: tok.v };
    }
    if (tok.t === 'const') {
      next();
      return { type: 'const', v: tok.v };
    }
    if (tok.t === 'var') {
      next();
      vars.add(tok.v);
      return { type: 'var', v: tok.v };
    }
    if (tok.t === 'fn') {
      const fn = next().v;
      let arg;
      if (peek()?.t === 'op' && peek().v === '(') {
        next();
        arg = parseAddSub();
        if (!arg || peek()?.t !== 'op' || peek().v !== ')') return null;
        next();
      } else {
        arg = parsePower();
        if (!arg) return null;
      }
      return { type: 'fn', fn, arg };
    }
    if (tok.t === 'op' && tok.v === '(') {
      next();
      const inner = parseAddSub();
      if (!inner || peek()?.t !== 'op' || peek().v !== ')') return null;
      next();
      return inner;
    }
    return null;
  }

  const ast = parseAddSub();
  if (!ast || pos !== tokens.length) return null;
  return { ast, vars: Array.from(vars).sort() };
}

function evalAst(node, env) {
  if (!node) return null;
  switch (node.type) {
    case 'num':
      return { re: node.v, im: 0 };
    case 'const':
      if (node.v === 'pi') return { re: Math.PI, im: 0 };
      if (node.v === 'e') return { re: Math.E, im: 0 };
      if (node.v === 'i') return { re: 0, im: 1 };
      return null;
    case 'var':
      return env[node.v] ?? null;
    case 'neg': {
      const v = evalAst(node.arg, env);
      return v ? { re: -v.re, im: -v.im } : null;
    }
    case 'bin': {
      const l = evalAst(node.left, env);
      const r = evalAst(node.right, env);
      if (!l || !r) return null;
      if (node.op === '+') return cAdd(l, r);
      if (node.op === '-') return cSub(l, r);
      if (node.op === '*') return cMul(l, r);
      if (node.op === '/') return cDiv(l, r);
      return null;
    }
    case 'pow': {
      const b = evalAst(node.base, env);
      const e = evalAst(node.exp, env);
      return b && e ? cPow(b, e) : null;
    }
    case 'fn': {
      const v = evalAst(node.arg, env);
      if (!v || Math.abs(v.im) > 1e-9) return null;
      const x = v.re;
      let res = NaN;
      if (node.fn === 'sqrt') res = x >= 0 ? Math.sqrt(x) : NaN;
      else if (node.fn === 'ln') res = x > 0 ? Math.log(x) : NaN;
      else if (node.fn === 'lg' || node.fn === 'log') res = x > 0 ? Math.log10(x) : NaN;
      else if (node.fn === 'sin') res = Math.sin(x);
      else if (node.fn === 'cos') res = Math.cos(x);
      else if (node.fn === 'tan') res = Math.tan(x);
      else if (node.fn === 'abs') res = Math.abs(x);
      return Number.isFinite(res) ? { re: res, im: 0 } : null;
    }
    default:
      return null;
  }
}

function areExpressionsEqual(uStr, eStr) {
  const pu = parseExpression(uStr);
  const pe = parseExpression(eStr);
  if (!pe) return null; // 标准答案不可解析 -> 降级自核
  if (!pu) return false;

  const allVars = Array.from(new Set([...pu.vars, ...pe.vars]));
  if (allVars.length === 0) {
    const vu = evalAst(pu.ast, {});
    const ve = evalAst(pe.ast, {});
    if (!ve) return null;
    return cClose(vu, ve);
  }

  for (let trial = 0; trial < PROBE_POOL.length; trial++) {
    const env = {};
    allVars.forEach((v, idx) => {
      env[v] = { re: PROBE_POOL[(trial + idx) % PROBE_POOL.length] + idx * 0.41, im: 0 };
    });
    const vu = evalAst(pu.ast, env);
    const ve = evalAst(pe.ast, env);
    if (!ve) return null;
    if (!cClose(vu, ve)) return false;
  }
  return true;
}

function areEquationsEqual(uStr, eStr) {
  const uParts = uStr.split('=');
  const eParts = eStr.split('=');
  if (eParts.length !== 2) return null;
  if (uParts.length !== 2) return false;

  const pu = parseExpression(`(${uParts[0]})-(${uParts[1]})`);
  const pe = parseExpression(`(${eParts[0]})-(${eParts[1]})`);
  if (!pe) return null;
  if (!pu) return false;

  const allVars = Array.from(new Set([...pu.vars, ...pe.vars]));
  let ratio = null;
  for (let trial = 0; trial < PROBE_POOL.length; trial++) {
    const env = {};
    allVars.forEach((v, idx) => {
      env[v] = { re: PROBE_POOL[(trial + idx) % PROBE_POOL.length] + idx * 0.73, im: 0 };
    });
    const vu = evalAst(pu.ast, env);
    const ve = evalAst(pe.ast, env);
    if (!vu || !ve) return false;
    const veMag = Math.hypot(ve.re, ve.im);
    const vuMag = Math.hypot(vu.re, vu.im);
    if (veMag < 1e-6) {
      if (vuMag > 1e-5) return false;
      continue;
    }
    const r = cDiv(vu, ve);
    if (!r || Math.hypot(r.re, r.im) < 1e-6) return false;
    if (!ratio) ratio = r;
    else if (!cClose(r, ratio, 1e-4)) return false;
  }
  return Boolean(ratio);
}

function areSetsEqual(uStr, eStr) {
  if (!eStr.startsWith('{') || !eStr.endsWith('}')) return null;
  if (!uStr.startsWith('{') || !uStr.endsWith('}')) return false;
  const uItems = uStr.slice(1, -1).split(',').filter(Boolean);
  const eItems = eStr.slice(1, -1).split(',').filter(Boolean);
  if (uItems.length !== eItems.length) return false;
  const used = new Set();
  for (const ei of eItems) {
    let matched = false;
    for (let j = 0; j < uItems.length; j++) {
      if (used.has(j)) continue;
      if (areExpressionsEqual(uItems[j], ei) === true) {
        used.add(j);
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}

/**
 * 判分主入口：返回 { status: 'right' | 'wrong' | 'manual', normalizedUser, normalizedExpected }
 */
export function checkMathAnswer(userRaw, expectedRaw) {
  const u = normalizeMathStr(userRaw);
  const e = normalizeMathStr(expectedRaw);
  if (!e) return { status: 'manual', normalizedUser: u, normalizedExpected: e };
  if (!u) return { status: 'wrong', normalizedUser: u, normalizedExpected: e };
  if (u === e) return { status: 'right', normalizedUser: u, normalizedExpected: e };

  let result = null;
  if (e.startsWith('{') && e.endsWith('}')) {
    result = areSetsEqual(u, e);
  } else if (e.includes('=')) {
    result = areEquationsEqual(u, e);
  } else {
    result = areExpressionsEqual(u, e);
  }

  if (result === true) return { status: 'right', normalizedUser: u, normalizedExpected: e };
  if (result === false) return { status: 'wrong', normalizedUser: u, normalizedExpected: e };
  return { status: 'manual', normalizedUser: u, normalizedExpected: e };
}

/**
 * 编译单变量实函数 f(x)（供迷你 Desmos 自由函数画图器安全求值，零 eval）
 */
export function compileRealFn(exprRaw) {
  let clean = normalizeMathStr(exprRaw);
  if (!clean) return null;
  // 允许用户输入 "y = x^2 - 2x" 或 "f(x) = x^2 - 2x"
  clean = clean.replace(/^(?:y|f\(x\)|g\(x\))=/i, '');
  const parsed = parseExpression(clean);
  if (!parsed) return null;
  if (parsed.vars.some((v) => v !== 'x')) return null;
  return (x) => {
    const res = evalAst(parsed.ast, { x: { re: x, im: 0 } });
    if (!res || Math.abs(res.im) > 1e-7 || !Number.isFinite(res.re)) return NaN;
    return res.re;
  };
}

/* ==================== 手机端 1 行数学符号快捷键盘 ==================== */
export const MATH_KEYPAD_KEYS = [
  { label: '√', insert: '√' },
  { label: '/', insert: '/' },
  { label: '-', insert: '-' },
  { label: '^', insert: '^' },
  { label: 'π', insert: 'π' },
  { label: 'ln', insert: 'ln' },
  { label: 'i', insert: 'i' },
  { label: '{ }', insert: '{}', cursorBack: 1 },
  { label: '=', insert: '=' }
];

export function renderMathKeypadHtml(targetId) {
  return `
    <div class="math-keypad" data-keypad-for="${targetId}">
      ${MATH_KEYPAD_KEYS.map(
        (k) => `<button type="button" class="math-key-btn" data-mk-insert="${k.insert}" data-mk-back="${k.cursorBack || 0}">${k.label}</button>`
      ).join('')}
    </div>
  `;
}

export function bindMathKeypad(container) {
  container.querySelectorAll('.math-keypad').forEach((bar) => {
    const targetId = bar.dataset.keypadFor;
    bar.querySelectorAll('[data-mk-insert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = container.querySelector(`#${targetId}`);
        if (!inp || inp.disabled) return;
        const ins = btn.dataset.mkInsert;
        const back = Number(btn.dataset.mkBack || 0);
        const start = inp.selectionStart ?? inp.value.length;
        const end = inp.selectionEnd ?? inp.value.length;
        inp.value = inp.value.slice(0, start) + ins + inp.value.slice(end);
        const nextPos = start + ins.length - back;
        inp.focus();
        inp.setSelectionRange(nextPos, nextPos);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  });
}
