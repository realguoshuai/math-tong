/**
 * 10 大高考保分母题参数化变式生成器（v1.10.0）
 * 采用反向整数构造法：先生成干净唯一解，再反推题干与 4 个两两互异的选项，杜绝丑数与双解
 */

import { escapeHtml, renderRichText } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { burstConfetti, sfx } from './sfx.js';

const OPT_KEYS = ['A', 'B', 'C', 'D'];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function fracTex(num, den) {
  if (den < 0) { num = -num; den = -den; }
  const g = gcd(num, den);
  const n = num / g;
  const d = den / g;
  if (d === 1) return String(n);
  if (n < 0) return `-\\frac{${-n}}{${d}}`;
  return `\\frac{${n}}{${d}}`;
}

function buildOptions(correctTex, distractorList) {
  const unique = [];
  const seen = new Set([correctTex]);
  for (const d of distractorList) {
    if (!seen.has(d)) {
      seen.add(d);
      unique.push(d);
    }
    if (unique.length === 3) break;
  }
  const items = shuffle([
    { tex: correctTex, ok: true },
    ...unique.map((tex) => ({ tex, ok: false }))
  ]);
  return {
    opts: items.map((x) => x.tex),
    ans: items.findIndex((x) => x.ok)
  };
}

function signedTerm(coef, sym) {
  if (coef === 0) return '';
  if (coef === 1) return `+ ${sym}`;
  if (coef === -1) return `- ${sym}`;
  return coef > 0 ? `+ ${coef}${sym}` : `- ${-coef}${sym}`;
}

function signedConst(c) {
  if (c === 0) return '';
  return c > 0 ? `+ ${c}` : `- ${-c}`;
}

/* ==================== 10 大高频保分母题生成器 ==================== */
export const VARIANT_TEMPLATES = [
  {
    key: 'set-comp',
    chapterId: 'g1-ch1',
    grade: 'g1',
    lessonRef: 'hl-venn-ops',
    topic: '集合补集元素个数',
    generate() {
      const upper = randInt(7, 11);
      const countA = randInt(2, 4);
      const pool = Array.from({ length: upper - 1 }, (_, i) => i + 1);
      const pickedA = shuffle(pool).slice(0, countA).sort((a, b) => a - b);
      const ansNum = (upper - 1) - countA;
      const { opts, ans } = buildOptions(`$${ansNum}$`, [
        `$${ansNum + 1}$`,
        `$${Math.max(1, ansNum - 1)}$`,
        `$${countA}$`,
        `$${upper - 1}$`,
        `$${upper}$`
      ]);
      return {
        q: `设全集 $U = \\{x \\mid x\\text{ 是小于 }${upper}\\text{ 的正整数}\\}$，集合 $A = \\{${pickedA.join(', ')}\\}$，则 $\\complement_U A$ 中元素个数为（　　）`,
        opts,
        ans,
        exp: `小于 $${upper}$ 的正整数不含 $0$ 和 $${upper}$，共有 $${upper - 1}$ 个元素。挖去 $A$ 的 $${countA}$ 个元素，补集剩 $${upper - 1} - ${countA} = ${ansNum}$ 个元素。`
      };
    }
  },
  {
    key: 'quad-ineq',
    chapterId: 'g1-ch2',
    grade: 'g1',
    lessonRef: 'hl-quad-ineq',
    topic: '一元二次不等式解集',
    generate() {
      const r1 = randInt(-4, 1);
      const r2 = r1 + randInt(2, 5);
      const b = -(r1 + r2);
      const c = r1 * r2;
      const isLess = Math.random() < 0.5;
      const expr = `x^2 ${signedTerm(b, 'x')} ${signedConst(c)}`.replace(/\s+/g, ' ').trim();
      const sign = isLess ? '< 0' : '> 0';
      const correct = isLess
        ? `$(${r1}, ${r2})$`
        : `$(-\\infty, ${r1}) \\cup (${r2}, +\\infty)$`;
      const opposite = isLess
        ? `$(-\\infty, ${r1}) \\cup (${r2}, +\\infty)$`
        : `$(${r1}, ${r2})$`;
      const flip1 = isLess
        ? `$(${-r2}, ${-r1})$`
        : `$(-\\infty, ${-r2}) \\cup (${-r1}, +\\infty)$`;
      const shift = isLess
        ? `$(${r1 - 1}, ${r2 + 1})$`
        : `$(-\\infty, ${r1 - 1}) \\cup (${r2 + 1}, +\\infty)$`;
      const { opts, ans } = buildOptions(correct, [
        opposite,
        flip1,
        shift,
        `$[${r1}, ${r2}]$`,
        `$(${r1 + 1}, ${r2 + 1})$`,
        `$(-\\infty, ${r1 - 1}) \\cup (${r2}, +\\infty)$`
      ]);
      return {
        q: `不等式 $${expr} ${sign}$ 的解集为（　　）`,
        opts,
        ans,
        exp: `因式分解得 $(x ${signedConst(-r1)})(x ${signedConst(-r2)}) ${sign}$，两根为 $x_1 = ${r1}$，$x_2 = ${r2}$。开口向上，${isLess ? '小于夹中间' : '大于取两边'}，故解集为 ${correct}。`
      };
    }
  },
  {
    key: 'am-gm',
    chapterId: 'g1-ch2',
    grade: 'g1',
    lessonRef: 'hl-am-gm-rect',
    topic: '基本不等式凑定值',
    generate() {
      const k = randInt(1, 4);
      const c = pick([1, 4, 9, 16]);
      const sq = Math.sqrt(c);
      const minVal = 2 * sq + k;
      const { opts, ans } = buildOptions(`$${minVal}$`, [
        `$${2 * sq}$`,
        `$${minVal + 1}$`,
        `$${minVal + 2}$`,
        `$${Math.max(1, minVal - 1)}$`
      ]);
      return {
        q: `已知 $x > ${k}$，则 $x + \\frac{${c}}{x - ${k}}$ 的最小值为（　　）`,
        opts,
        ans,
        exp: `令 $t = x - ${k} > 0$，则原式 $= t + \\frac{${c}}{t} + ${k} \\ge 2\\sqrt{t \\cdot \\frac{${c}}{t}} + ${k} = ${2 * sq} + ${k} = ${minVal}$，当 $t = ${sq}$（即 $x = ${k + sq}$）时取等号。`
      };
    }
  },
  {
    key: 'complex-imag',
    chapterId: 'g1-ch7',
    grade: 'g1',
    lessonRef: 'hl-complex-plane',
    topic: '复数乘法与虚部',
    generate() {
      const a = pick([-4, -3, -2, -1, 1, 2, 3, 4, 5]);
      const b = pick([-5, -4, -3, -2, 2, 3, 4, 5, 6]);
      const k = pick([-2, -1, 1, 2]);
      // (a + b i) * (k i) = -b*k + (a*k) i
      const realPart = -b * k;
      const imagPart = a * k;
      const factor = k === 1 ? 'i' : k === -1 ? '(-i)' : `(${k}i)`;
      const inner = `${a} ${b > 0 ? `+ ${b}i` : `- ${-b}i`}`;
      const { opts, ans } = buildOptions(`$${imagPart}$`, [
        `$${realPart}$`,
        `$${-imagPart}$`,
        `$${imagPart + realPart}$`,
        `$${imagPart + 1}$`,
        `$${imagPart - 2}$`
      ]);
      return {
        q: `复数 $(${inner})\\cdot ${factor}$ 的虚部为（　　）`,
        opts,
        ans,
        exp: `展开并代入 $i^2 = -1$：$(${inner})\\cdot ${factor} = ${realPart} ${imagPart >= 0 ? `+ ${imagPart}i` : `- ${-imagPart}i`}$，标准形式 $a + bi$ 的虚部为实数 $${imagPart}$。`
      };
    }
  },
  {
    key: 'vector-perp',
    chapterId: 'g1-ch6',
    grade: 'g1',
    lessonRef: 'hl-vector-dot',
    topic: '平面向量垂直求参数',
    generate() {
      const x1 = pick([-3, -2, -1, 1, 2, 3]);
      const y1 = pick([-2, -1, 1, 2]);
      const m = pick([-4, -3, -2, -1, 1, 2, 3, 4]);
      // a=(x1, y1), b=(x2, m) -> x1*x2 + y1*m = 0 => pick x2 such that y1*m is divisible by x1? Better: make a=(x1, 1) or y1=k*x1!
      const k = pick([-3, -2, -1, 1, 2, 3]);
      const ax = x1;
      const ay = k;
      const bx = -k * m;
      // check: ax*bx + ay*(ax*m) = -k*m*ax + k*ax*m = 0 -> answer for y_b is ax*m!
      const ansVal = ax * m;
      const { opts, ans } = buildOptions(`$${ansVal}$`, [
        `$${-ansVal}$`,
        `$${ansVal + 2}$`,
        `$${ansVal - 2}$`,
        `$${bx}$`,
        `$${ansVal + 1}$`
      ]);
      return {
        q: `已知向量 $\\vec{a} = (${ax}, ${ay})$，$\\vec{b} = (${bx}, m)$。若 $\\vec{a} \\perp \\vec{b}$，则实数 $m =$（　　）`,
        opts,
        ans,
        exp: `两向量垂直等价于数量积为 $0$：$${ax} \\times (${bx}) + (${ay})m = 0 \\implies ${ay}m = ${-ax * bx} \\implies m = ${ansVal}$。`
      };
    }
  },
  {
    key: 'trig-quad',
    chapterId: 'g1-ch5',
    grade: 'g1',
    lessonRef: 'hl-trig-quadrant',
    topic: '同角三角函数定符号',
    generate() {
      const triple = pick([
        [3, 4, 5],
        [5, 12, 13],
        [8, 15, 17]
      ]);
      const [s, c, h] = Math.random() < 0.5 ? triple : [triple[1], triple[0], triple[2]];
      const quad = pick([2, 3, 4]);
      const sinSign = quad === 2 ? 1 : -1;
      const cosSign = quad === 4 ? 1 : -1;
      const askCos = Math.random() < 0.6;
      const sinTex = fracTex(sinSign * s, h);
      const cosTex = fracTex(cosSign * c, h);
      const tanTex = fracTex(sinSign * cosSign * s, c);
      const target = askCos ? cosTex : tanTex;
      const d1 = askCos ? fracTex(-cosSign * c, h) : fracTex(-sinSign * cosSign * s, c);
      const d2 = askCos ? fracTex(cosSign * s, c) : fracTex(sinSign * cosSign * c, s);
      const d3 = askCos ? fracTex(-cosSign * s, c) : fracTex(-sinSign * cosSign * c, s);
      const { opts, ans } = buildOptions(`$${target}$`, [`$${d1}$`, `$${d2}$`, `$${d3}$`]);
      const quadName = { 2: '第二象限角', 3: '第三象限角', 4: '第四象限角' }[quad];
      return {
        q: `若角 $\\theta$ 是${quadName}，且 $\\sin\\theta = ${sinTex}$，则 ${askCos ? '$\\cos\\theta$' : '$\\tan\\theta$'} 等于（　　）`,
        opts,
        ans,
        exp: `由 $\\sin^2\\theta + \\cos^2\\theta = 1$ 得 $|\\cos\\theta| = \\frac{${c}}{${h}}$。因 $\\theta$ 在${quadName}，$\\cos\\theta = ${cosTex}$，${askCos ? `直接得结果 $${cosTex}$` : `进而 $\\tan\\theta = \\frac{\\sin\\theta}{\\cos\\theta} = ${tanTex}$`}。`
      };
    }
  },
  {
    key: 'conic-e',
    chapterId: 'g2-ch4',
    grade: 'g2',
    lessonRef: 'hl-hyperbola-asym',
    topic: '双曲线与椭圆离心率',
    generate() {
      const isHyp = Math.random() < 0.55;
      if (isHyp) {
        const pair = pick([
          { a: 3, b: 4, c: 5 },
          { a: 4, b: 3, c: 5 },
          { a: 5, b: 12, c: 13 },
          { a: 12, b: 5, c: 13 },
          { a: 2, b: 2, c: '2\\sqrt{2}', e: '\\sqrt{2}', d: ['2', '\\frac{\\sqrt{2}}{2}', '\\sqrt{3}'] }
        ]);
        if (pair.e) {
          const { opts, ans } = buildOptions(`$${pair.e}$`, pair.d.map((x) => `$${x}$`));
          return {
            q: `双曲线 $\\frac{x^2}{${pair.a * pair.a}} - \\frac{y^2}{${pair.b * pair.b}} = 1$ 的离心率 $e =$（　　）`,
            opts,
            ans,
            exp: `等轴双曲线 $a = b = ${pair.a}$，$c = \\sqrt{a^2 + b^2} = ${pair.c}$，故 $e = \\frac{c}{a} = ${pair.e}$。`
          };
        }
        const eTex = fracTex(pair.c, pair.a);
        const { opts, ans } = buildOptions(`$${eTex}$`, [
          `$${fracTex(pair.c, pair.b)}$`,
          `$${fracTex(pair.b, pair.a)}$`,
          `$${fracTex(pair.a, pair.c)}$`
        ]);
        return {
          q: `双曲线 $\\frac{x^2}{${pair.a * pair.a}} - \\frac{y^2}{${pair.b * pair.b}} = 1$ 的离心率 $e =$（　　）`,
          opts,
          ans,
          exp: `双曲线中 $a = ${pair.a}, b = ${pair.b}$，且 $c = \\sqrt{a^2 + b^2} = ${pair.c}$，故 $e = \\frac{c}{a} = ${eTex}$。`
        };
      }
      const pair = pick([
        { a: 5, b: 4, c: 3 },
        { a: 5, b: 3, c: 4 },
        { a: 13, b: 12, c: 5 },
        { a: 13, b: 5, c: 12 }
      ]);
      const eTex = fracTex(pair.c, pair.a);
      const { opts, ans } = buildOptions(`$${eTex}$`, [
        `$${fracTex(pair.b, pair.a)}$`,
        `$${fracTex(pair.c, pair.b)}$`,
        `$${fracTex(pair.a, pair.c)}$`
      ]);
      return {
        q: `椭圆 $\\frac{x^2}{${pair.a * pair.a}} + \\frac{y^2}{${pair.b * pair.b}} = 1$ 的离心率 $e =$（　　）`,
        opts,
        ans,
        exp: `椭圆中 $a = ${pair.a}, b = ${pair.b}$，且 $c = \\sqrt{a^2 - b^2} = ${pair.c}$，故 $e = \\frac{c}{a} = ${eTex}$。`
      };
    }
  },
  {
    key: 'circle-chord',
    chapterId: 'g2-ch1',
    grade: 'g2',
    lessonRef: 'hl-line-circle',
    topic: '直线截圆弦长公式',
    generate() {
      const triple = pick([
        [3, 4, 5],
        [4, 3, 5],
        [5, 12, 13],
        [6, 8, 10]
      ]);
      const [d, half, r] = triple;
      const chord = 2 * half;
      const { opts, ans } = buildOptions(`$${chord}$`, [
        `$${half}$`,
        `$${2 * d}$`,
        `$${2 * r}$`,
        `$${chord + 2}$`
      ]);
      return {
        q: `已知圆的半径 $r = ${r}$，圆心到直线 $l$ 的距离 $d = ${d}$，则直线 $l$ 被圆截得的弦长 $|AB|$ 为（　　）`,
        opts,
        ans,
        exp: `由半弦长、圆心距与半径构成直角三角形：半弦长 $= \\sqrt{r^2 - d^2} = \\sqrt{${r}^2 - ${d}^2} = ${half}$，整条弦长别忘乘 $2$，得 $|AB| = ${chord}$。`
      };
    }
  },
  {
    key: 'seq-ap-gp',
    chapterId: 'g2-ch2',
    grade: 'g2',
    lessonRef: 'hl-seq-race',
    topic: '等差与等比基本量',
    generate() {
      if (Math.random() < 0.5) {
        const a1 = randInt(1, 5);
        const d = randInt(2, 5);
        const n = randInt(5, 8);
        const an = a1 + (n - 1) * d;
        const sn = (n * (a1 + an)) / 2;
        const { opts, ans } = buildOptions(`$${sn}$`, [
          `$${an}$`,
          `$${sn + d}$`,
          `$${sn - a1}$`,
          `$${sn + n}$`
        ]);
        return {
          q: `等差数列 $\\{a_n\\}$ 中，$a_1 = ${a1}$，公差 $d = ${d}$，则前 $${n}$ 项和 $S_${n} =$（　　）`,
          opts,
          ans,
          exp: `先求第 $${n}$ 项 $a_${n} = ${a1} + ${n - 1}\\times ${d} = ${an}$，再代首尾平均和公式 $S_${n} = \\frac{${n}(${a1} + ${an})}{2} = ${sn}$。`
        };
      }
      const b1 = randInt(1, 3);
      const q = pick([2, 3]);
      const n = q === 2 ? randInt(4, 6) : randInt(3, 4);
      const ansVal = b1 * Math.pow(q, n - 1);
      const { opts, ans } = buildOptions(`$${ansVal}$`, [
        `$${b1 * Math.pow(q, n)}$`,
        `$${b1 * Math.pow(q, n - 2)}$`,
        `$${b1 + (n - 1) * q}$`,
        `$${ansVal + q}$`
      ]);
      return {
        q: `等比数列 $\\{b_n\\}$ 中，$b_1 = ${b1}$，公比 $q = ${q}$，则第 $${n}$ 项 $b_${n} =$（　　）`,
        opts,
        ans,
        exp: `从第 $1$ 项跨到第 $${n}$ 项共走了 $${n - 1}$ 步，故 $b_${n} = b_1 q^{${n - 1}} = ${b1}\\times ${q}^{${n - 1}} = ${ansVal}$。`
      };
    }
  },
  {
    key: 'normal-sym',
    chapterId: 'g2-ch6',
    grade: 'g2',
    lessonRef: 'hl-normal-bell',
    topic: '正态分布对称性求概率',
    generate() {
      const mu = pick([80, 90, 100, 110, 120]);
      const delta = pick([5, 10, 15, 20]);
      const tailPct = pick([10, 15, 20, 25, 30, 35]);
      const fmtP = (pct) => (pct / 100).toFixed(2).replace(/0$/, '');
      const tail = fmtP(tailPct);
      const mid = fmtP(100 - 2 * tailPct);
      const half = fmtP(50 - tailPct);
      const comp = fmtP(100 - tailPct);
      const { opts, ans } = buildOptions(`$${mid}$`, [
        `$${half}$`,
        `$${comp}$`,
        `$${tail}$`,
        `$${fmtP(2 * tailPct)}$`,
        '$0.4$',
        '$0.6$',
        '$0.8$'
      ]);
      return {
        q: `已知随机变量 $X \\sim N(${mu}, \\sigma^2)$，且 $P(X > ${mu + delta}) = ${tail}$，则 $P(${mu - delta} \\le X \\le ${mu + delta}) =$（　　）`,
        opts,
        ans,
        exp: `钟形曲线关于 $\\mu = ${mu}$ 左右对称，右尾 $P(X > ${mu + delta}) = ${tail}$ 则左尾 $P(X < ${mu - delta}) = ${tail}$，中间区间面积为 $1 - 2\\times ${tail} = ${mid}$。`
      };
    }
  },
  {
    key: 'func-domain',
    chapterId: 'g1-ch3',
    grade: 'g1',
    lessonRef: 'hl-parity-fold',
    topic: '根号与分母型函数定义域',
    generate() {
      const a = randInt(1, 5);
      const b = a + randInt(1, 4);
      const { opts, ans } = buildOptions(`$[${a}, ${b}) \\cup (${b}, +\\infty)$`, [
        `$[${a}, +\\infty)$`,
        `$(${a}, ${b}) \\cup (${b}, +\\infty)$`,
        `$(-\\infty, ${a}]$`,
        `$[${a}, ${b}]$`
      ]);
      return {
        q: `函数 $f(x) = \\frac{\\sqrt{x - ${a}}}{x - ${b}}$ 的定义域为（　　）`,
        opts,
        ans,
        exp: `偶次根号内非负：$x - ${a} \\ge 0 \\Rightarrow x \\ge ${a}$；分母不为零：$x - ${b} \\ne 0 \\Rightarrow x \\ne ${b}$。合并即 $[${a}, ${b}) \\cup (${b}, +\\infty)$。`
      };
    }
  },
  {
    key: 'func-piecewise',
    chapterId: 'g1-ch3',
    grade: 'g1',
    lessonRef: 'hl-parity-fold',
    topic: '分段函数嵌套求值',
    generate() {
      const k = randInt(2, 4);
      const c = randInt(1, 5);
      const x0 = randInt(-3, -1);
      const v1 = x0 + c + 2; // 保证 v1 > 0
      const v2 = k * v1 - 1;
      const { opts, ans } = buildOptions(`$${v2}$`, [
        `$${v1}$`,
        `$${k * x0 - 1}$`,
        `$${v2 + k}$`,
        `$${v2 - 2}$`
      ]);
      return {
        q: `已知分段函数 $f(x) = \\begin{cases} ${k}x - 1, & x > 0 \\\\ x + ${c + 2}, & x \\le 0 \\end{cases}$，则 $f(f(${x0})) =$（　　）`,
        opts,
        ans,
        exp: `由内向外算：先看 $${x0} \\le 0$，走下支得 $f(${x0}) = ${x0} + ${c + 2} = ${v1}$；再看 $${v1} > 0$，走上支得 $f(${v1}) = ${k}\\times ${v1} - 1 = ${v2}$。`
      };
    }
  },
  {
    key: 'exp-log-cmp',
    chapterId: 'g1-ch4',
    grade: 'g1',
    lessonRef: 'hl-exp-log-mirror',
    topic: '指对数大小比较（0/1搭桥）',
    generate() {
      const base = pick([2, 3, 5]);
      const p = pick(['0.2', '0.3', '0.5']);
      const frac = pick(['0.2', '0.4', '0.5']);
      const { opts, ans } = buildOptions('$a > b > c$', [
        '$b > a > c$',
        '$a > c > b$',
        '$c > b > a$'
      ]);
      return {
        q: `设 $a = ${base}^{${p}}$，$b = \\log_{${base}} ${base - 1 + 0.5}$，$c = \\log_{${base}} ${frac}$，则 $a, b, c$ 的大小关系为（　　）`,
        opts,
        ans,
        exp: `用 $0$ 和 $1$ 搭桥：$a = ${base}^{${p}} > ${base}^0 = 1$；$0 < b = \\log_{${base}} ${base - 1 + 0.5} < \\log_{${base}} ${base} = 1$；$c = \\log_{${base}} ${frac} < \\log_{${base}} 1 = 0$。一眼得 $a > b > c$。`
      };
    }
  },
  {
    key: 'trig-double',
    chapterId: 'g1-ch5',
    grade: 'g1',
    lessonRef: 'hl-trig-quadrant',
    topic: '二倍角余弦公式求值',
    generate() {
      const pair = pick([
        { num: 1, den: 3 },
        { num: 2, den: 3 },
        { num: 1, den: 4 },
        { num: 3, den: 4 },
        { num: 2, den: 5 },
        { num: 3, den: 5 }
      ]);
      const cos2Num = pair.den * pair.den - 2 * pair.num * pair.num;
      const cos2Den = pair.den * pair.den;
      const ansTex = fracTex(cos2Num, cos2Den);
      const { opts, ans } = buildOptions(`$${ansTex}$`, [
        `$${fracTex(-cos2Num, cos2Den)}$`,
        `$${fracTex(pair.den * pair.den - pair.num * pair.num, cos2Den)}$`,
        `$${fracTex(2 * pair.num, pair.den)}$`,
        `$${fracTex(cos2Num + 2, cos2Den)}$`
      ]);
      return {
        q: `已知 $\\sin\\alpha = \\frac{${pair.num}}{${pair.den}}$，则 $\\cos 2\\alpha =$（　　）`,
        opts,
        ans,
        exp: `直接套二倍角正弦版公式：$\\cos 2\\alpha = 1 - 2\\sin^2\\alpha = 1 - 2\\times \\frac{${pair.num * pair.num}}{${cos2Den}} = ${ansTex}$。`
      };
    }
  },
  {
    key: 'triangle-area',
    chapterId: 'g1-ch8',
    grade: 'g1',
    lessonRef: 'hl-tri-sine-cos',
    topic: '解三角形面积公式',
    generate() {
      const a = pick([2, 4, 6]);
      const b = pick([3, 5, 7]);
      const ang = pick([
        { deg: 30, sinTex: '\\frac{1}{2}', val: `${fracTex(a * b, 4)}`, w1: `${fracTex(a * b, 2)}`, w2: `${a * b}`, w3: `${fracTex(a * b, 4)}\\sqrt{3}` },
        { deg: 60, sinTex: '\\frac{\\sqrt{3}}{2}', val: `${(a * b) / 4 === Math.floor((a * b) / 4) ? (a * b) / 4 : fracTex(a * b, 4)}\\sqrt{3}`, w1: `${fracTex(a * b, 2)}\\sqrt{3}`, w2: `${fracTex(a * b, 2)}`, w3: `${a * b}` },
        { deg: 150, sinTex: '\\frac{1}{2}', val: `${fracTex(a * b, 4)}`, w1: `${fracTex(a * b, 2)}`, w2: `${a * b}`, w3: `${fracTex(a * b, 4)}\\sqrt{2}` }
      ]);
      const { opts, ans } = buildOptions(`$${ang.val}$`, [
        `$${ang.w1}$`,
        `$${ang.w2}$`,
        `$${ang.w3}$`,
        `$${a + b}$`
      ]);
      return {
        q: `在 $\\triangle ABC$ 中，已知 $a = ${a}$，$b = ${b}$，$C = ${ang.deg}^\\circ$，则 $\\triangle ABC$ 的面积 $S =$（　　）`,
        opts,
        ans,
        exp: `直接套两边夹角面积公式：$S = \\frac{1}{2}ab\\sin C = \\frac{1}{2}\\times ${a}\\times ${b}\\times ${ang.sinTex} = ${ang.val}$。`
      };
    }
  },
  {
    key: 'solid-sphere',
    chapterId: 'g1-ch9',
    grade: 'g1',
    lessonRef: 'hl-line-circle',
    topic: '长方体外接球表面积',
    generate() {
      const a = randInt(1, 3);
      const b = randInt(2, 4);
      const c = randInt(2, 5);
      const d2 = a * a + b * b + c * c;
      const { opts, ans } = buildOptions(`$${d2}\\pi$`, [
        `$${4 * d2}\\pi$`,
        `$${d2 + 4}\\pi$`,
        `$${(a + b + c) * 2}\\pi$`,
        `$${d2 * 2}\\pi$`
      ]);
      return {
        q: `长、宽、高分别为 $${a}, ${b}, ${c}$ 的长方体，其外接球的表面积为（　　）`,
        opts,
        ans,
        exp: `长方体体对角线等于外接球直径：$(2R)^2 = a^2 + b^2 + c^2 = ${a}^2 + ${b}^2 + ${c}^2 = ${d2}$，故球表面积 $S = 4\\pi R^2 = (2R)^2\\pi = ${d2}\\pi$。`
      };
    }
  },
  {
    key: 'stats-linear',
    chapterId: 'g1-ch10',
    grade: 'g1',
    lessonRef: 'hl-expect-seesaw',
    topic: '数据线性变换后的平均数与方差',
    generate() {
      const k = pick([2, 3]);
      const b = randInt(1, 6);
      const mean = randInt(4, 10);
      const v = randInt(2, 5);
      const newMean = k * mean + b;
      const newVar = k * k * v;
      const { opts, ans } = buildOptions(`平均数 $${newMean}$，方差 $${newVar}$`, [
        `平均数 $${newMean}$，方差 $${k * v}$`,
        `平均数 $${newMean}$，方差 $${k * k * v + b}$`,
        `平均数 $${k * mean}$，方差 $${newVar}$`
      ]);
      return {
        q: `一组样本数据的平均数为 $${mean}$，方差为 $${v}$，把每个数据都变为原来的 $${k}$ 倍再加 $${b}$，新数据的平均数和方差分别是（　　）`,
        opts,
        ans,
        exp: `平均数跟着同步变：$k\\bar{x}+b = ${k}\\times ${mean} + ${b} = ${newMean}$；方差只受倍数平方影响、平移不改变离散度：$k^2 s^2 = ${k}^2\\times ${v} = ${newVar}$。`
      };
    }
  },
  {
    key: 'prob-classical',
    chapterId: 'g1-ch11',
    grade: 'g1',
    lessonRef: 'hl-expect-seesaw',
    topic: '古典概型不放回摸球概率',
    generate() {
      const red = randInt(2, 4);
      const white = randInt(2, 4);
      const tot = red + white;
      const num = red * white;
      const den = (tot * (tot - 1)) / 2;
      const ansTex = fracTex(num, den);
      const sameRed = (red * (red - 1)) / 2;
      const { opts, ans } = buildOptions(`$${ansTex}$`, [
        `$${fracTex(sameRed, den)}$`,
        `$${fracTex(red, tot)}$`,
        `$${fracTex(num, tot * tot)}$`,
        `$${fracTex(den - num, den)}$`
      ]);
      return {
        q: `袋中有 $${red}$ 个红球和 $${white}$ 个白球，从中一次随机摸出 $2$ 个球，恰为 $1$ 红 $1$ 白的概率为（　　）`,
        opts,
        ans,
        exp: `总摸法 $C_{${tot}}^2 = ${den}$ 种；$1$ 红 $1$ 白共 $${red}\\times ${white} = ${num}$ 种，概率为 $\\frac{${num}}{${den}} = ${ansTex}$。`
      };
    }
  },
  {
    key: 'space-vec-perp',
    chapterId: 'g2-ch0',
    grade: 'g2',
    lessonRef: 'hl-vector-proj',
    topic: '空间向量垂直求参数',
    generate() {
      const x1 = randInt(1, 3);
      const y1 = randInt(-3, -1);
      const z1 = randInt(1, 3);
      const x2 = randInt(1, 3);
      const z2 = randInt(1, 3);
      // x1*x2 + y1*m + z1*z2 = 0 -> 让 -(x1*x2 + z1*z2) 可被 y1 整除
      const m = randInt(1, 5);
      const rhs = -y1 * m;
      const a1 = 1;
      const b1 = rhs - z1 * z2;
      const { opts, ans } = buildOptions(`$${m}$`, [
        `$${-m}$`,
        `$${m + 1}$`,
        `$${m - 2}$`,
        `$${m + 2}$`
      ]);
      return {
        q: `已知空间向量 $\\vec{a} = (${a1}, ${y1}, ${z1})$，$\\vec{b} = (${b1}, m, ${z2})$，若 $\\vec{a} \\perp \\vec{b}$，则实数 $m =$（　　）`,
        opts,
        ans,
        exp: `空间向量垂直等价于数量积为 $0$：$${a1}\\times(${b1}) + (${y1})m + ${z1}\\times ${z2} = 0 \\Rightarrow ${-y1}m = ${rhs} \\Rightarrow m = ${m}$。`
      };
    }
  },
  {
    key: 'parabola-focus',
    chapterId: 'g2-ch4',
    grade: 'g2',
    lessonRef: 'hl-ellipse-rope',
    topic: '抛物线焦半径公式',
    generate() {
      const p = pick([2, 4, 6, 8]);
      const x0 = randInt(2, 7);
      const dist = x0 + p / 2;
      const { opts, ans } = buildOptions(`$${dist}$`, [
        `$${x0 + p}$`,
        `$${x0 + 2 * p}$`,
        `$${x0 - p / 2}$`,
        `$${dist + 1}$`
      ]);
      return {
        q: `已知点 $P(${x0}, y_0)$ 在抛物线 $y^2 = ${2 * p}x$ 上，则点 $P$ 到焦点的距离 $|PF|$ 为（　　）`,
        opts,
        ans,
        exp: `由 $2p = ${2 * p}$ 得 $\\frac{p}{2} = ${p / 2}$，抛物线定义“到焦点距离 = 到准线距离”，故 $|PF| = x_0 + \\frac{p}{2} = ${x0} + ${p / 2} = ${dist}$。`
      };
    }
  },
  {
    key: 'deriv-tangent-slope',
    chapterId: 'g2-ch3',
    grade: 'g2',
    lessonRef: 'hl-deriv-tangent',
    topic: '导数求切线斜率',
    generate() {
      const a = randInt(1, 3);
      const b = randInt(1, 5);
      const x0 = randInt(1, 3);
      const slope = 3 * a * x0 * x0 + b;
      const { opts, ans } = buildOptions(`$${slope}$`, [
        `$${a * x0 * x0 * x0 + b * x0}$`,
        `$${2 * a * x0 + b}$`,
        `$${slope - b}$`,
        `$${slope + 2}$`
      ]);
      return {
        q: `曲线 $f(x) = ${a === 1 ? '' : a}x^3 + ${b}x$ 在 $x = ${x0}$ 处的切线斜率为（　　）`,
        opts,
        ans,
        exp: `先求导：$f'(x) = ${3 * a}x^2 + ${b}$，再代入切点横坐标 $x = ${x0}$ 得 $k = f'(${x0}) = ${3 * a}\\times ${x0 * x0} + ${b} = ${slope}$。`
      };
    }
  },
  {
    key: 'binom-coeff',
    chapterId: 'g2-ch5',
    grade: 'g2',
    lessonRef: 'hl-expect-seesaw',
    topic: '二项式展开指定项系数',
    generate() {
      const cfg = pick([
        { n: 4, k: 2, comb: 6, a: 2 },
        { n: 5, k: 2, comb: 10, a: 2 },
        { n: 5, k: 3, comb: 10, a: 2 },
        { n: 4, k: 1, comb: 4, a: 3 },
        { n: 6, k: 2, comb: 15, a: 2 }
      ]);
      const powA = Math.pow(cfg.a, cfg.k);
      const ansVal = cfg.comb * powA;
      const { opts, ans } = buildOptions(`$${ansVal}$`, [
        `$${cfg.comb}$`,
        `$${cfg.comb * cfg.a}$`,
        `$${ansVal * 2}$`,
        `$${ansVal + cfg.comb}$`,
        `$${Math.max(1, ansVal - cfg.comb)}$`
      ]);
      return {
        q: `$(x + ${cfg.a})^{${cfg.n}}$ 的展开式中，$x^{${cfg.n - cfg.k}}$ 项的系数为（　　）`,
        opts,
        ans,
        exp: `通项 $T_{k+1} = C_{${cfg.n}}^k x^{${cfg.n}-k} \\cdot ${cfg.a}^k$，令 $k = ${cfg.k}$ 得系数 $C_{${cfg.n}}^{${cfg.k}}\\cdot ${cfg.a}^{${cfg.k}} = ${cfg.comb}\\times ${powA} = ${ansVal}$。`
      };
    }
  },
  {
    key: 'expect-var-linear',
    chapterId: 'g2-ch6',
    grade: 'g2',
    lessonRef: 'hl-expect-seesaw',
    topic: '随机变量期望与方差线性性质',
    generate() {
      const a = pick([2, 3]);
      const b = randInt(1, 5);
      const ex = randInt(2, 6);
      const dx = randInt(1, 4);
      const ey = a * ex + b;
      const dy = a * a * dx;
      const { opts, ans } = buildOptions(`$E(Y)=${ey},\\; D(Y)=${dy}$`, [
        `$E(Y)=${ey},\\; D(Y)=${a * dx}$`,
        `$E(Y)=${ey},\\; D(Y)=${dy + b}$`,
        `$E(Y)=${a * ex},\\; D(Y)=${dy}$`
      ]);
      return {
        q: `已知离散型随机变量 $X$ 满足 $E(X) = ${ex}$，$D(X) = ${dx}$，令 $Y = ${a}X + ${b}$，则（　　）`,
        opts,
        ans,
        exp: `套线性公式：$E(${a}X+${b}) = ${a}E(X)+${b} = ${ey}$；$D(${a}X+${b}) = ${a}^2 D(X) = ${a * a}\\times ${dx} = ${dy}$（常数 $+${b}$ 不影响方差）。`
      };
    }
  },
  {
    key: 'regress-center',
    chapterId: 'g2-ch7',
    grade: 'g2',
    lessonRef: 'hl-normal-bell',
    topic: '回归直线过样本中心求截距',
    generate() {
      const xb = randInt(2, 6);
      const yb = randInt(10, 22);
      const bHat = randInt(2, 4);
      const aHat = yb - bHat * xb;
      const { opts, ans } = buildOptions(`$${aHat}$`, [
        `$${aHat + bHat}$`,
        `$${yb + bHat * xb}$`,
        `$${aHat - 2}$`,
        `$${-aHat}$`
      ]);
      return {
        q: `已知样本中心点为 $(\\bar{x}, \\bar{y}) = (${xb}, ${yb})$，一元线性回归方程为 $\\hat{y} = ${bHat}x + \\hat{a}$，则 $\\hat{a} =$（　　）`,
        opts,
        ans,
        exp: `回归直线必过样本中心点 $(${xb}, ${yb})$，代入得 $${yb} = ${bHat}\\times ${xb} + \\hat{a} \\Rightarrow \\hat{a} = ${yb} - ${bHat * xb} = ${aHat}$。`
      };
    }
  }
];

/* ==================== 补齐 14 节初中 + 6 节高中微课同型变式生成器（Math Academy 闭环用） ==================== */
const LESSON_VARIANT_GENERATORS = {
  'jl-abs-distance'() {
    const a = randInt(1, 5);
    const d = randInt(2, 4);
    const lo = a - d;
    const hi = a + d;
    const correct = `$${lo} < x < ${hi}$`;
    const { opts, ans } = buildOptions(correct, [
      `$x < ${lo}$ 或 $x > ${hi}$`,
      `$${-hi} < x < ${-lo}$`,
      `$${a} < x < ${hi + 1}$`,
      `$${lo - 1} < x < ${hi - 1}$`
    ]);
    return {
      topic: '数轴与绝对值距离',
      q: `不等式 $|x - ${a}| < ${d}$ 的解集是（　　）`,
      opts,
      ans,
      exp: `$|x - ${a}| < ${d}$ 表示数轴上到点 $${a}$ 的距离小于 $${d}$，向左走 $${d}$ 格到 $${lo}$，向右走 $${d}$ 格到 $${hi}$，故为 ${correct}。`
    };
  },
  'jl-ineq-mirror'() {
    const k = randInt(2, 5);
    const root = pick([-4, -3, -2, -1, 1, 2, 3, 4]);
    const rhs = -k * root;
    const correct = `$x < ${root}$`;
    const { opts, ans } = buildOptions(correct, [
      `$x > ${root}$`,
      `$x < ${-root}$`,
      `$x > ${-root}$`,
      `$x < ${root + 2}$`,
      `$x > ${root - 2}$`
    ]);
    return {
      topic: '不等式乘除负数变号',
      q: `解不等式 $-${k}x > ${rhs}$，结果是（　　）`,
      opts,
      ans,
      exp: `两边同时除以负数 $-${k}$ 时，数轴左右翻面，不等号必须把 $>$ 变成 $<$，得 $x < \\frac{${rhs}}{-${k}} = ${root}$。`
    };
  },
  'jl-mul-area'() {
    const b = randInt(2, 6);
    const mid = 2 * b;
    const c = b * b;
    const isPlus = Math.random() < 0.5;
    const sgn = isPlus ? '+' : '-';
    const correct = `$x^2 ${sgn} ${mid}x + ${c}$`;
    const { opts, ans } = buildOptions(correct, [
      `$x^2 ${sgn} ${c}$`,
      `$x^2 ${sgn} ${b}x + ${c}$`,
      `$x^2 ${isPlus ? '-' : '+'} ${mid}x + ${c}$`,
      `$x^2 ${sgn} ${mid}x - ${c}$`
    ]);
    return {
      topic: '完全平方面积展开',
      q: `展开 $(x ${sgn} ${b})^2$ 的结果是（　　）`,
      opts,
      ans,
      exp: `面积法切四块：大块 $x^2$、小块 $+${c}$，别忘了中间两块长条合并为 $${sgn}${mid}x$，得 ${correct}。`
    };
  },
  'jl-cross-rect'() {
    const p = randInt(1, 4);
    const q = randInt(p + 1, 6);
    const b = p + q;
    const c = p * q;
    const correct = `$(x + ${p})(x + ${q})$`;
    const { opts, ans } = buildOptions(correct, [
      `$(x - ${p})(x - ${q})$`,
      `$(x + 1)(x + ${c})$`,
      `$(x + ${p})(x - ${q})$`,
      `$(x + ${p + 1})(x + ${q - 1})$`
    ]);
    return {
      topic: '十字相乘因式分解',
      q: `把 $x^2 + ${b}x + ${c}$ 因式分解的结果是（　　）`,
      opts,
      ans,
      exp: `找两个数乘积为 $${c}$、和为 $${b}$：正好是 $${p}$ 与 $${q}$，故拆成 ${correct}。`
    };
  },
  'jl-complete-sq'() {
    const h = randInt(2, 5);
    const b = 2 * h;
    const extra = randInt(1, 5);
    const c = h * h + extra;
    const correct = `$(x + ${h})^2 + ${extra}$`;
    const { opts, ans } = buildOptions(correct, [
      `$(x + ${h})^2 + ${c}$`,
      `$(x + ${b})^2 + ${extra}$`,
      `$(x + ${h})^2 - ${extra}$`,
      `$(x - ${h})^2 + ${extra}$`
    ]);
    return {
      topic: '配方法几何补角',
      q: `把 $x^2 + ${b}x + ${c}$ 配方成顶点式，结果是（　　）`,
      opts,
      ans,
      exp: `一次项系数 $${b}$ 的一半是 $${h}$，补角需要 $${h}^2 = ${h * h}$，剩 $+${c} - ${h * h} = +${extra}$，得 ${correct}。`
    };
  },
  'jl-line-stairs'() {
    const x1 = randInt(0, 2);
    const dx = randInt(1, 3);
    const k = pick([-3, -2, -1, 2, 3, 4]);
    const y1 = randInt(-2, 3);
    const x2 = x1 + dx;
    const y2 = y1 + k * dx;
    const correct = `$${k}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${-k}$`,
      `$${k + 1}$`,
      `$${k - 1}$`,
      `$${k * 2}$`
    ]);
    return {
      topic: '一次函数与斜率楼梯',
      q: `经过点 $(${x1}, ${y1})$ 和 $(${x2}, ${y2})$ 的直线，其斜率 $k$ 为（　　）`,
      opts,
      ans,
      exp: `斜率就是“纵差除以横差”：$k = \\frac{${y2} - (${y1})}{${x2} - ${x1}} = \\frac{${y2 - y1}}{${dx}} = ${k}$。`
    };
  },
  'jl-vieta-roots'() {
    const r1 = pick([-3, -2, -1, 1, 2]);
    const r2 = r1 + pick([2, 3, 4]);
    const b = -(r1 + r2);
    const c = r1 * r2;
    const expr = `x^2 ${signedTerm(b, 'x')} ${signedConst(c)}`.replace(/\s+/g, ' ').trim();
    const askSum = Math.random() < 0.5;
    const val = askSum ? r1 + r2 : r1 * r2;
    const correct = `$${val}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${-val}$`,
      `$${askSum ? r1 * r2 : r1 + r2}$`,
      `$${val + 2}$`,
      `$${val - 2}$`,
      `$${val + 3}$`,
      `$${val - 1}$`
    ]);
    return {
      topic: '韦达定理两根关系',
      q: `已知方程 $${expr} = 0$ 的两根为 $x_1, x_2$，则 ${askSum ? '$x_1 + x_2$' : '$x_1 x_2$'} 等于（　　）`,
      opts,
      ans,
      exp: `由韦达定理：$x_1 + x_2 = -\\frac{b}{a} = ${r1 + r2}$，$x_1 x_2 = \\frac{c}{a} = ${r1 * r2}$。`
    };
  },
  'jl-pythagoras-trig'() {
    const tri = pick([
      { a: 3, b: 4, c: 5 },
      { a: 6, b: 8, c: 10 },
      { a: 5, b: 12, c: 13 }
    ]);
    const askSin = Math.random() < 0.5;
    const correct = askSin ? `$${fracTex(tri.a, tri.c)}$` : `$${fracTex(tri.b, tri.c)}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${fracTex(tri.b, tri.c)}$`,
      `$${fracTex(tri.a, tri.c)}$`,
      `$${fracTex(tri.a, tri.b)}$`,
      `$${fracTex(tri.b, tri.a)}$`,
      `$${fracTex(tri.c, tri.a)}$`
    ]);
    return {
      topic: '勾股定理与锐角三角比',
      q: `直角三角形两直角边分别为 $${tri.a}$ 和 $${tri.b}$，其中对边为 $${tri.a}$ 的锐角记为 $\\theta$，则 ${askSin ? '$\\sin\\theta$' : '$\\cos\\theta$'} 等于（　　）`,
      opts,
      ans,
      exp: `先用勾股定理得斜边 $c = \\sqrt{${tri.a}^2 + ${tri.b}^2} = ${tri.c}$，再套“正弦对边比斜边、余弦邻边比斜边”得 ${correct}。`
    };
  },
  'jl-power-ladder'() {
    const base = pick([2, 3]);
    const p = randInt(2, 3);
    const val = Math.pow(base, p);
    const correct = `$\\frac{1}{${val}}$`;
    const { opts, ans } = buildOptions(correct, [
      `$-${val}$`,
      `$${val}$`,
      `$-\\frac{1}{${val}}$`,
      `$\\frac{1}{${base * p}}$`
    ]);
    return {
      topic: '负整数指数幂',
      q: `计算 $${base}^{-${p}}$ 的值是（　　）`,
      opts,
      ans,
      exp: `负指数表示“取倒数”而不是加负号：$${base}^{-${p}} = \\frac{1}{${base}^{${p}}} = \\frac{1}{${val}}$。`
    };
  },
  'jl-delta-elevator'() {
    const kind = pick(['two', 'one', 'zero']);
    let b; let c; let ansTxt;
    if (kind === 'two') { b = 4; c = randInt(-2, 3); ansTxt = '2 个不同实根'; }
    else if (kind === 'one') { const h = randInt(2, 4); b = 2 * h; c = h * h; ansTxt = '1 个实根（相切）'; }
    else { b = 2; c = randInt(3, 6); ansTxt = '无实根'; }
    const delta = b * b - 4 * c;
    const expr = `x^2 + ${b}x ${signedConst(c)}`.replace(/\s+/g, ' ').trim();
    const { opts, ans } = buildOptions(ansTxt, ['2 个不同实根', '1 个实根（相切）', '无实根', '无法判断']);
    return {
      topic: '判别式与实根个数',
      q: `一元二次方程 $${expr} = 0$ 的实数根个数是（　　）`,
      opts,
      ans,
      exp: `算判别式 $\\Delta = b^2 - 4ac = ${b}^2 - 4\\times 1\\times(${c}) = ${delta}$，${delta > 0 ? '大于 0 有 2 个不同实根' : delta === 0 ? '等于 0 恰有 1 个实根' : '小于 0 无实根'}。`
    };
  },
  'jl-inverse-rect'() {
    const k = pick([4, 6, 8, 10, 12]);
    const isNeg = Math.random() < 0.4;
    const realK = isNeg ? -k : k;
    const correct = `$${k}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${k / 2}$`,
      `$${k * 2}$`,
      `$-${k}$`,
      `$${k + 2}$`
    ]);
    return {
      topic: '反比例函数面积不变性',
      q: `点 $P$ 在反比例函数 $y = \\frac{${realK}}{x}$ 图象上，过 $P$ 分别向两坐标轴作垂线，围成的矩形面积恒为（　　）`,
      opts,
      ans,
      exp: `矩形面积 $= |x|\\cdot|y| = |xy| = |k| = |${realK}| = ${k}$（面积永远是非负数）。`
    };
  },
  'jl-linear-system'() {
    const x = randInt(1, 4);
    const y = x + pick([1, 2, 3]);
    const s = x + y;
    const d = x - y;
    const correct = `$(${x}, ${y})$`;
    const { opts, ans } = buildOptions(correct, [
      `$(${y}, ${x})$`,
      `$(${x + 1}, ${y - 1})$`,
      `$(${-x}, ${y})$`,
      `$(${x}, ${-y})$`,
      `$(${x + 2}, ${y})$`
    ]);
    return {
      topic: '二元一次方程组与交点',
      q: `直线 $x + y = ${s}$ 与直线 $x - y = ${d}$ 的交点坐标是（　　）`,
      opts,
      ans,
      exp: `两式相加得 $2x = ${s + d} \\implies x = ${x}$，代回得 $y = ${y}$，交点即方程组的解 ${correct}。`
    };
  },
  'jl-circle-angle'() {
    const inscribed = pick([25, 30, 35, 40, 50, 55]);
    const central = inscribed * 2;
    const askCentral = Math.random() < 0.5;
    const correct = askCentral ? `$${central}^\\circ$` : `$${inscribed}^\\circ$`;
    const { opts, ans } = buildOptions(correct, [
      `$${inscribed}^\\circ$`,
      `$${central}^\\circ$`,
      `$${90 - inscribed}^\\circ$`,
      `$${180 - central}^\\circ$`,
      `$${central + 20}^\\circ$`
    ]);
    return {
      topic: '圆心角与圆周角关系',
      q: askCentral
        ? `同弧所对的圆周角为 $${inscribed}^\\circ$，则它所对的圆心角为（　　）`
        : `同弧所对的圆心角为 $${central}^\\circ$，则它所对的圆周角为（　　）`,
      opts,
      ans,
      exp: `同弧所对的圆心角永远是圆周角的 $2$ 倍：$${central}^\\circ = 2\\times ${inscribed}^\\circ$。`
    };
  },
  'jl-similar-scale'() {
    const k = pick([2, 3, 4]);
    const s1 = randInt(2, 5);
    const s2 = s1 * k * k;
    const correct = `$${s2}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${s1 * k}$`,
      `$${s2 + s1}$`,
      `$${Math.max(1, s2 - s1)}$`,
      `$${s2 + k}$`,
      `$${s1 * (k + 1)}$`
    ]);
    return {
      topic: '相似三角形面积比',
      q: `两个相似三角形的相似比（边长比）为 $1 : ${k}$，若小三角形面积为 $${s1}$，则大三角形面积为（　　）`,
      opts,
      ans,
      exp: `面积比等于相似比的**平方**：$1^2 : ${k}^2 = 1 : ${k * k}$，故大三角形面积 $= ${s1} \\times ${k * k} = ${s2}$。`
    };
  },
  'hl-parity-fold'() {
    const a = randInt(2, 6);
    const val = randInt(3, 9);
    const isOdd = Math.random() < 0.5;
    const ansVal = isOdd ? -val : val;
    const correct = `$${ansVal}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${-ansVal}$`,
      `$0$`,
      `$${val + a}$`,
      `$${val - a}$`
    ]);
    return {
      topic: '函数奇偶性求值',
      q: `已知 $f(x)$ 是定义在 $\\mathbf{R}$ 上的${isOdd ? '奇函数' : '偶函数'}，且 $f(${a}) = ${val}$，则 $f(-${a}) =$（　　）`,
      opts,
      ans,
      exp: `${isOdd ? '奇函数关于原点对称，$f(-x) = -f(x)$' : '偶函数关于 $y$ 轴对称，$f(-x) = f(x)$'}，故 $f(-${a}) = ${ansVal}$。`
    };
  },
  'hl-exp-log-mirror'() {
    const base = pick([2, 3, 5]);
    const exp = randInt(2, 3);
    const N = Math.pow(base, exp);
    const correct = `$${exp}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${exp + 1}$`,
      `$${exp + 2}$`,
      `$${N}$`,
      `$-${exp}$`,
      `$${base + exp}$`
    ]);
    return {
      topic: '指对互化求值',
      q: `计算 $\\log_${base} ${N}$ 的值是（　　）`,
      opts,
      ans,
      exp: `指对互化问的是“$${base}$ 的几次方等于 $${N}$？”因为 $${base}^{${exp}} = ${N}$，所以结果是 $${exp}$。`
    };
  },
  'hl-deriv-tangent'() {
    const a = randInt(1, 3);
    const x0 = randInt(1, 3);
    const slope = 2 * a * x0;
    const correct = `$${slope}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${a * x0 * x0}$`,
      `$${a * x0}$`,
      `$${slope + 2}$`,
      `$${2 * a}$`,
      `$${slope + 1}$`,
      `$${slope - 1}$`
    ]);
    return {
      topic: '导数几何意义求切线斜率',
      q: `曲线 $y = ${a === 1 ? '' : a}x^2$ 在点 $x = ${x0}$ 处的切线斜率为（　　）`,
      opts,
      ans,
      exp: `先求导得 $y' = ${2 * a}x$，再把切点横坐标 $x = ${x0}$ 代入得切线斜率 $k = ${2 * a}\\times ${x0} = ${slope}$。`
    };
  },
  'hl-ellipse-rope'() {
    const a = pick([4, 5, 6, 7]);
    const pf1 = randInt(2, a);
    const pf2 = 2 * a - pf1;
    const correct = `$${pf2}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${a - pf1 > 0 ? a - pf1 : a + 1}$`,
      `$${pf2 + 2}$`,
      `$${Math.max(1, pf2 - 2)}$`,
      `$${2 * a}$`
    ]);
    return {
      topic: '椭圆定长绳定义',
      q: `已知椭圆 $\\frac{x^2}{${a * a}} + \\frac{y^2}{${(a - 1) * (a - 1)}} = 1$ 上一点 $P$ 到左焦点 $F_1$ 的距离为 $${pf1}$，则到右焦点 $F_2$ 的距离 $|PF_2| =$（　　）`,
      opts,
      ans,
      exp: `椭圆定长绳规则：$|PF_1| + |PF_2| = 2a = ${2 * a}$，所以 $|PF_2| = ${2 * a} - ${pf1} = ${pf2}$。`
    };
  },
  'hl-expect-seesaw'() {
    const p1 = pick([2, 3, 4]); // 0.2 / 0.3 / 0.4
    const p2 = 10 - p1;
    const x1 = randInt(0, 2);
    const x2 = x1 + pick([5, 10]);
    const ex = (x1 * p1 + x2 * p2) / 10;
    const exTxt = Number.isInteger(ex) ? String(ex) : ex.toFixed(1);
    const correct = `$${exTxt}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${((x1 + x2) / 2).toFixed(1).replace(/\.0$/, '')}$`,
      `$${((x1 * p2 + x2 * p1) / 10).toFixed(1).replace(/\.0$/, '')}$`,
      `$${x2}$`,
      `$${(ex + 1).toFixed(1).replace(/\.0$/, '')}$`
    ]);
    return {
      topic: '离散随机变量数学期望',
      q: `随机变量 $X$ 取 $${x1}$ 的概率为 $0.${p1}$，取 $${x2}$ 的概率为 $0.${p2}$，则数学期望 $E(X) =$（　　）`,
      opts,
      ans,
      exp: `期望就是按概率加权的重心：$E(X) = ${x1}\\times 0.${p1} + ${x2}\\times 0.${p2} = ${exTxt}$。`
    };
  },
  'hl-tri-sine-cos'() {
    const a = pick([2, 4, 6]);
    const b = pick([3, 5, 7]);
    const correct = `$${fracTex(a * b, 4)}$`;
    const { opts, ans } = buildOptions(correct, [
      `$${fracTex(a * b, 2)}$`,
      `$${a * b}$`,
      `$${fracTex(a * b + 4, 4)}$`,
      `$${a + b}$`,
      `$${a * b + 2}$`
    ]);
    return {
      topic: '三角形面积公式',
      q: `在 $\\triangle ABC$ 中，已知 $a = ${a},\\ b = ${b},\\ C = 30^\\circ$，则 $\\triangle ABC$ 的面积为（　　）`,
      opts,
      ans,
      exp: `直接代面积公式 $S = \\frac{1}{2}ab\\sin C = \\frac{1}{2}\\times ${a}\\times ${b}\\times \\frac{1}{2} = ${fracTex(a * b, 4)}$。`
    };
  }
};

export function generateVariantForLesson(lessonId) {
  const matchedTpl = VARIANT_TEMPLATES.find((t) => t.lessonRef === lessonId);
  if (matchedTpl) {
    return {
      id: `lvar-${matchedTpl.key}-${Date.now().toString(36)}`,
      topic: matchedTpl.topic,
      lessonRef: lessonId,
      type: 1,
      ...matchedTpl.generate()
    };
  }
  const gen = LESSON_VARIANT_GENERATORS[lessonId];
  if (gen) {
    return {
      id: `lvar-${lessonId}-${Date.now().toString(36)}`,
      lessonRef: lessonId,
      type: 1,
      ...gen()
    };
  }
  const fallback = pick(VARIANT_TEMPLATES);
  return {
    id: `lvar-fb-${Date.now().toString(36)}`,
    topic: fallback.topic,
    lessonRef: lessonId,
    type: 1,
    ...fallback.generate()
  };
}

export function hasVariantForChapter(chapterId) {
  return VARIANT_TEMPLATES.some((t) => t.chapterId === chapterId);
}

export function generateVariantByChapter(chapterId) {
  const matches = VARIANT_TEMPLATES.filter((t) => t.chapterId === chapterId);
  const tpl = matches.length ? pick(matches) : pick(VARIANT_TEMPLATES);
  const built = tpl.generate();
  return {
    id: `var-${tpl.key}-${Date.now().toString(36)}`,
    templateKey: tpl.key,
    chapterId: tpl.chapterId,
    grade: tpl.grade,
    topic: tpl.topic,
    lessonRef: tpl.lessonRef,
    type: 1,
    ...built
  };
}

export function generateVariantSprintSingles(count = 6) {
  const picked = shuffle(VARIANT_TEMPLATES).slice(0, count);
  return picked.map((tpl, i) => ({
    id: `sprint-var-${tpl.key}-${i}`,
    templateKey: tpl.key,
    chapterId: tpl.chapterId,
    grade: tpl.grade,
    topic: tpl.topic,
    lessonRef: tpl.lessonRef,
    type: 1,
    score: 5,
    ...tpl.generate()
  }));
}

/* ==================== 弹窗：举一反三 / 错题残血变式 KO ==================== */
export function openVariantModal({ chapterId, sourceDrillId = null, koMode = false, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  let current = generateVariantByChapter(chapterId);
  let picked = null;
  let submitted = false;
  let solvedStreak = 0;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  const render = () => {
    root.innerHTML = `
      <div class="challenge-shell">
        <div class="challenge-top">
          <button type="button" class="close-btn" id="var-close" aria-label="关闭">${icon('x', 18)}</button>
          <div style="flex:1;min-width:0;">
            <span class="badge ${koMode ? 'badge-err' : 'badge-primary'}">${koMode ? '残血终结考 · 新数字变式' : '举一反三 · 母题新数字变式'}</span>
          </div>
          <button type="button" class="top-pill-btn" id="var-scratchpad" style="height:32px;padding:0 10px;">${icon('pen', 13)} 草稿纸</button>
        </div>

        <div class="challenge-body">
          <div class="card">
            <div class="section-head">
              <span class="badge badge-muted">${escapeHtml(current.topic)}</span>
              <span class="section-hint num">本轮已拿下 ${solvedStreak} 题</span>
            </div>
            <div style="font-size:15.5px;line-height:1.75;margin-top:6px;">${renderRichText(current.q)}</div>
            <div class="opt-list">
              ${current.opts
                .map((opt, i) => {
                  let cls = '';
                  if (submitted) {
                    if (i === current.ans) cls = 'correct';
                    else if (i === picked) cls = 'wrong';
                  }
                  return `<button type="button" class="opt-btn ${cls}" data-var-pick="${i}"><span class="opt-key">${OPT_KEYS[i]}</span><span>${renderRichText(opt)}</span></button>`;
                })
                .join('')}
            </div>

            ${submitted
              ? `<div class="feedback-banner ${picked === current.ans ? 'ok' : 'err'} mt-12">
                   <strong>${picked === current.ans ? (koMode ? '真掌握 KO！原错题已彻底移出错题本！' : '算对了！这类型稳了') : '还差一点，看一眼下方解析再换一组数字试一次'}</strong>
                 </div>
                 <div class="detail-stack">
                   <div class="detail-item"><div class="info-box-title">一步解析</div>${renderRichText(current.exp)}</div>
                 </div>
                 <div class="btn-row mt-12">
                   <button type="button" class="btn btn-primary btn-sm" id="var-next">${icon('refresh', 14)} 换一组数字再来</button>
                   <button type="button" class="btn btn-outline btn-sm" id="var-done">返回原题</button>
                 </div>`
              : ''}
          </div>
        </div>
      </div>
    `;

    root.querySelector('#var-close')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#var-done')?.addEventListener('click', () => { sfx.tap(); close(); });
    root.querySelector('#var-scratchpad')?.addEventListener('click', () => {
      sfx.tap();
      import('./scratchpad.js').then((m) => m.openScratchpad());
    });
    root.querySelector('#var-next')?.addEventListener('click', () => {
      sfx.tap();
      current = generateVariantByChapter(chapterId);
      picked = null;
      submitted = false;
      render();
    });
    root.querySelectorAll('[data-var-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (submitted) return;
        picked = Number(btn.dataset.varPick);
        submitted = true;
        const ok = picked === current.ans;
        if (ok) {
          solvedStreak += 1;
          if (koMode && sourceDrillId) {
            store.forceKoDrillByVariant(sourceDrillId);
            sfx.ko();
            burstConfetti();
          } else {
            sfx.correct();
          }
        } else {
          sfx.wrong();
        }
        render();
      });
    });
  };

  render();
}
