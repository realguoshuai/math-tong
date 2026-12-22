/**
 * 本地持久化存储（localStorage + JSON 导入导出）
 */

const STORAGE_KEY = 'math-tong-state-v1';

const REVIEW_INTERVAL_MS = {
  forgot: 30 * 60 * 1000,       // 30 分钟后优先复习
  fuzzy: 24 * 60 * 60 * 1000,   // 1 天后复习
  mastered: 4 * 24 * 60 * 60 * 1000 // 4 天后巩固
};

function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getYesterdayKey() {
  const d = new Date(Date.now() - 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createDefaultState() {
  return {
    schemaVersion: 1,
    theme: 'light',
    activeGrade: 'g1',
    streak: {
      count: 0,
      lastDate: null
    },
    dailyLog: {
      date: getTodayKey(),
      formulasDone: 0,
      problemsDone: 0
    },
    formulaProgress: {},
    problemRecords: {},
    pwaGuideDismissed: false,
    aiConfig: {
      enabled: false,
      endpoint: '',
      apiKey: '',
      model: 'deepseek-chat'
    }
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const merged = {
      ...createDefaultState(),
      ...parsed,
      streak: { ...createDefaultState().streak, ...(parsed.streak || {}) },
      dailyLog: { ...createDefaultState().dailyLog, ...(parsed.dailyLog || {}) },
      aiConfig: { ...createDefaultState().aiConfig, ...(parsed.aiConfig || {}) },
      formulaProgress: parsed.formulaProgress && typeof parsed.formulaProgress === 'object' ? parsed.formulaProgress : {},
      problemRecords: parsed.problemRecords && typeof parsed.problemRecords === 'object' ? parsed.problemRecords : {}
    };
    if (merged.dailyLog.date !== getTodayKey()) {
      merged.dailyLog = { date: getTodayKey(), formulasDone: 0, problemsDone: 0 };
    }
    return merged;
  } catch {
    return createDefaultState();
  }
}

let state = loadState();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 隐私模式或存储满时保持内存态可用
  }
  listeners.forEach((fn) => fn(state));
}

function touchActivity(type) {
  const today = getTodayKey();
  if (state.dailyLog.date !== today) {
    state.dailyLog = { date: today, formulasDone: 0, problemsDone: 0 };
  }
  if (type === 'formula') state.dailyLog.formulasDone += 1;
  if (type === 'problem') state.dailyLog.problemsDone += 1;

  if (state.streak.lastDate !== today) {
    if (state.streak.lastDate === getYesterdayKey()) {
      state.streak.count += 1;
    } else {
      state.streak.count = 1;
    }
    state.streak.lastDate = today;
  }
}

export const store = {
  getState() {
    return state;
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  setTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    persist();
  },

  setActiveGrade(gradeId) {
    state.activeGrade = gradeId;
    persist();
  },

  dismissPwaGuide() {
    state.pwaGuideDismissed = true;
    persist();
  },

  markFormula(formulaId, status) {
    const prev = state.formulaProgress[formulaId];
    const now = Date.now();
    const interval = REVIEW_INTERVAL_MS[status] ?? REVIEW_INTERVAL_MS.fuzzy;
    state.formulaProgress[formulaId] = {
      status,
      reviewCount: (prev?.reviewCount || 0) + 1,
      nextReviewAt: now + interval,
      updatedAt: now
    };
    touchActivity('formula');
    persist();
  },

  recordProblem(problemId, result, unlockedSteps) {
    const prev = state.problemRecords[problemId];
    state.problemRecords[problemId] = {
      result,
      unlockedSteps,
      attempts: (prev?.attempts || 0) + 1,
      updatedAt: Date.now()
    };
    touchActivity('problem');
    persist();
  },

  updateAiConfig(partial) {
    state.aiConfig = { ...state.aiConfig, ...partial };
    persist();
  },

  exportJson() {
    return JSON.stringify(
      {
        app: 'math-tong',
        exportedAt: new Date().toISOString(),
        data: {
          ...state,
          // 导出备份时默认脱敏移除 apiKey，防止分享备份时泄露密钥
          aiConfig: { ...state.aiConfig, apiKey: '' }
        }
      },
      null,
      2
    );
  },

  importJson(rawText) {
    const parsed = JSON.parse(rawText);
    const payload = parsed?.app === 'math-tong' && parsed.data ? parsed.data : parsed;
    if (!payload || typeof payload !== 'object' || typeof payload.formulaProgress !== 'object' || typeof payload.problemRecords !== 'object') {
      throw new Error('备份文件格式不正确，请选择「数学通」导出的 JSON 备份。');
    }
    state = {
      ...createDefaultState(),
      ...payload,
      aiConfig: state.aiConfig
    };
    persist();
  },

  resetProgress() {
    const { theme, activeGrade, aiConfig, pwaGuideDismissed } = state;
    state = {
      ...createDefaultState(),
      theme,
      activeGrade,
      aiConfig,
      pwaGuideDismissed
    };
    persist();
  }
};
