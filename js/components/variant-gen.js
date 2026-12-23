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
  }
];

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
