/**
 * AI 数学助教适配层（v1.13.0：多轮苏格拉底对话 + 主流大模型一键预设 + 连通性检测）
 * 纯前端直连 OpenAI 兼容接口（API Key 仅存本机，导出备份自动脱敏）。
 */

import { store } from './store.js';

export const AI_PRESETS = [
  { id: 'deepseek', label: 'DeepSeek 官方', endpoint: 'https://api.deepseek.com/v1', model: 'deepseek-chat', vision: false },
  { id: 'zhipu-v', label: '智谱视觉 GLM-4V（支持看图）', endpoint: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4v-flash', vision: true },
  { id: 'qwen-v', label: '通义视觉 Qwen-VL（支持看图）', endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-vl-plus', vision: true },
  { id: 'qwen', label: '通义千问 Qwen-Plus', endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', vision: false },
  { id: 'zhipu', label: '智谱 GLM-4-Flash', endpoint: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', vision: false },
  { id: 'kimi', label: '月之暗面 Kimi', endpoint: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k', vision: false }
];

export function buildCoachMessages({
  problem = null,
  context = null,
  unlockedStep = 0,
  userQuestion = '',
  imageDataUrl = null,
  history = [],
  relatedFormulas = [],
  relatedJunior = []
} = {}) {
  const formulaNames = relatedFormulas.map((f) => `${f.title} (${f.formula})`).join('；') || '无';
  const juniorNames = relatedJunior.map((j) => `${j.title} (${j.formula})`).join('；') || '无';

  const ctxLines = [];
  if (problem) {
    ctxLines.push(`当前三步破题：${problem.title} — ${problem.stem}`);
    ctxLines.push(`考点与易错锚点：${problem.aiContext || '基础巩固'}`);
    ctxLines.push(`涉及高中公式：${formulaNames}`);
    ctxLines.push(`涉及初中前置公式：${juniorNames}`);
    ctxLines.push(`学生目前已展开到第 ${unlockedStep} 步提示。`);
  } else if (context) {
    if (context.topic) ctxLines.push(`当前考点：${context.topic}`);
    if (context.q || context.stem) ctxLines.push(`当前题干：${context.q || context.stem}`);
    if (Array.isArray(context.opts) && context.opts.length) {
      const keys = ['A', 'B', 'C', 'D'];
      ctxLines.push(`选项：${context.opts.map((o, i) => `${keys[i] || i + 1}.${o}`).join('  ')}`);
    }
    if (context.ansDisplay) ctxLines.push(`标准答案：${context.ansDisplay}`);
    if (context.exp) ctxLines.push(`参考解析：${context.exp}`);
  } else {
    ctxLines.push('当前为自由提问模式，学生可能会输入自己学校作业或试卷上的数学题。');
  }

  const systemPrompt = [
    '你是「数学通」的河南新高考（人教A版 2019 五册）高中数学筑基助教，专门辅导数学基础薄弱（60–90分段）的高中生。',
    '教学铁律：',
    '1. 语气温和、用大白话分步拆解，绝不使用超纲竞赛技巧或已删除的老高考考点（如线性规划/三视图/极坐标/系统抽样）。',
    '2. 独立性检验等统计表述严格遵守 2019 人教A版新教材（使用小概率值 α 与零假设 H0）。',
    '3. 苏格拉底式启发：优先讲清“第一步从题干哪个关键词想到哪个公式”，如果涉及初中基础断层（如十字相乘、绝对值、二次函数配方），用 1 句话顺手补齐。',
    '4. 所有行内数学公式使用 $...$ 包裹，控制篇幅在 220 字以内，手机端易读。',
    ...ctxLines
  ].join('\n');

  const trimmedHistory = Array.isArray(history)
    ? history
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.content)
        .slice(-8)
        .map((m) => ({ role: m.role, content: String(m.content) }))
    : [];

  const msgs = [{ role: 'system', content: systemPrompt }, ...trimmedHistory];
  const promptText = userQuestion || (imageDataUrl
    ? '请看这张题目或手写草稿图片：如果是作业题请带我找第一步思路；如果是我的草稿请指出哪一步算错了。'
    : '我卡在这一步了，请用最简单的大白话告诉我第一步怎么想？');

  if (imageDataUrl) {
    msgs.push({
      role: 'user',
      content: [
        { type: 'text', text: promptText },
        { type: 'image_url', image_url: { url: imageDataUrl } }
      ]
    });
  } else if (userQuestion || trimmedHistory.length === 0) {
    msgs.push({ role: 'user', content: promptText });
  }
  return msgs;
}

export function isAiReady(overrideConfig = null) {
  const aiConfig = overrideConfig || store.getState().aiConfig;
  return Boolean(aiConfig?.enabled && aiConfig.endpoint?.trim() && aiConfig.apiKey?.trim());
}

function normalizeEndpoint(raw) {
  const clean = String(raw || '').trim().replace(/\/+$/, '');
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

async function callChatCompletion(aiConfig, messages, maxTokens = 650) {
  const url = normalizeEndpoint(aiConfig.endpoint);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiConfig.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: aiConfig.model?.trim() || 'deepseek-chat',
        messages,
        temperature: 0.35,
        max_tokens: maxTokens
      })
    });
  } catch {
    throw new Error('网络请求被拦截或连接失败（常见原因：第三方中转站未开启浏览器跨域 CORS，建议换 DeepSeek / 通义千问 / 智谱官方地址）');
  }

  if (res.status === 401) throw new Error('API Key 无效或已过期（HTTP 401），请检查密钥是否复制完整');
  if (res.status === 402 || res.status === 429) throw new Error(`接口余额不足或触发限流（HTTP ${res.status}）`);
  if (res.status === 400) {
    const hasImg = messages.some((m) => Array.isArray(m.content));
    if (hasImg) {
      throw new Error('当前所选模型不支持看图（HTTP 400），请前往「我的 → AI 配置」一键切换到「智谱视觉 GLM-4V」或「通义视觉 Qwen-VL」');
    }
  }
  if (!res.ok) throw new Error(`AI 接口返回异常（HTTP ${res.status}），请检查 Base URL 与模型名`);

  const data = await res.json();
  const reply = data?.choices?.[0]?.message?.content;
  if (!reply) throw new Error('AI 未返回有效回复内容');
  return reply.trim();
}

export async function askCoach(payload = {}) {
  const { aiConfig } = store.getState();
  if (!isAiReady(aiConfig)) {
    return {
      ok: false,
      mode: 'offline',
      message: '尚未开启 AI 助教。请前往「我的 → AI 助教配置」选择 DeepSeek / 通义 / 智谱预设并填入你的 API Key 即可随时追问。'
    };
  }
  const messages = buildCoachMessages(payload);
  const reply = await callChatCompletion(aiConfig, messages);
  return { ok: true, mode: 'live', message: reply };
}

export async function testAiConnection(tempConfig = null) {
  const cfg = tempConfig || store.getState().aiConfig;
  if (!cfg?.endpoint?.trim() || !cfg?.apiKey?.trim()) {
    throw new Error('请先填写接口地址（Base URL）和 API Key');
  }
  const reply = await callChatCompletion(
    cfg,
    [
      { role: 'system', content: '你是数学通连接测试助手。' },
      { role: 'user', content: '请只回复“连接成功”四个字。' }
    ],
    24
  );
  return { ok: true, reply };
}
