/**
 * AI 数学助教预留适配层（二期平滑接入 OpenAI 兼容接口）
 * 一期纯静态运行，不依赖任何后端或外部 API。
 */

import { store } from './store.js';

export function buildCoachMessages({ problem, unlockedStep, userQuestion, relatedFormulas = [], relatedJunior = [] }) {
  const formulaNames = relatedFormulas.map((f) => `${f.title} (${f.formula})`).join('；') || '无';
  const juniorNames = relatedJunior.map((j) => `${j.title} (${j.formula})`).join('；') || '无';

  const systemPrompt = [
    '你是「数学通」的河南新高考（人教A版）高中数学筑基助教，专门辅导数学基础薄弱的高中生。',
    '教学原则：',
    '1. 语气温和、鼓励为主，用大白话拆解步骤，绝不使用超纲竞赛技巧。',
    '2. 采用苏格拉底式启发：优先帮学生看懂“第一步该写什么”以及涉及的初中基础公式，不要一口气甩出长篇大论。',
    '3. 所有数学公式使用 $...$ 包裹，简明清晰。',
    `当前题目：${problem.title} — ${problem.stem}`,
    `考点与易错锚点：${problem.aiContext || '基础巩固'}`,
    `涉及高中公式：${formulaNames}`,
    `涉及初中前置公式：${juniorNames}`,
    `学生目前已展开到第 ${unlockedStep} 步提示。`
  ].join('\n');

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userQuestion || '我卡在这一步了，请用最简单的大白话告诉我下一步怎么想？' }
  ];
}

export function isAiReady() {
  const { aiConfig } = store.getState();
  return Boolean(aiConfig.enabled && aiConfig.endpoint.trim() && aiConfig.apiKey.trim());
}

export async function askCoach(payload) {
  const { aiConfig } = store.getState();
  if (!isAiReady()) {
    return {
      ok: false,
      mode: 'offline',
      message: '当前处于纯静态离线模式。后期接入 AI 时，只需在「我的 → AI 助教预留接口」填写 OpenAI 兼容接口地址与密钥即可启用启发式追问。'
    };
  }

  const endpoint = aiConfig.endpoint.trim().replace(/\/+$/, '');
  const url = endpoint.endsWith('/chat/completions') ? endpoint : `${endpoint}/chat/completions`;
  const messages = buildCoachMessages(payload);

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${aiConfig.apiKey.trim()}`
    },
    body: JSON.stringify({
      model: aiConfig.model.trim() || 'deepseek-chat',
      messages,
      temperature: 0.4
    })
  });

  if (!res.ok) {
    throw new Error(`AI 接口返回异常 (${res.status})`);
  }

  const data = await res.json();
  const reply = data?.choices?.[0]?.message?.content;
  if (!reply) {
    throw new Error('AI 未返回有效回复内容');
  }
  return { ok: true, mode: 'live', message: reply };
}
