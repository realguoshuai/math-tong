/**
 * 本地持久化存储（v1.3.0：多学习者分仓 + 5 类错因 + 2格血条连对消除 + 初中微课/音效/排雷/实验通关记录 + 保底分评估）
 */

const META_KEY = 'math-tong-meta-v2';
const LEARNER_KEY_PREFIX = 'math-tong-learner-v2-';
const LEGACY_V1_KEY = 'math-tong-state-v1';

export const ERROR_CAUSES = [
  { id: 'forgot_formula', label: '公式忘了', cls: 'badge-warn' },
  { id: 'no_idea', label: '没思路/断层', cls: 'badge-err' },
  { id: 'concept_blur', label: '概念不清', cls: 'badge-warn' },
  { id: 'misread', label: '审题偏差', cls: 'badge-warn' },
  { id: 'calc_error', label: '计算粗心', cls: 'badge-err' }
];

export const CAUSE_MAP = Object.fromEntries(ERROR_CAUSES.map((c) => [c.id, c]));

const REVIEW_INTERVAL_MS = {
  forgot: 30 * 60 * 1000,
  fuzzy: 24 * 60 * 60 * 1000,
  mastered: 4 * 24 * 60 * 60 * 1000
};

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getYesterdayKey() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function genId() {
  return 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function createDefaultProgress() {
  return {
    activeGrade: 'g1',
    streak: { count: 0, lastDate: null },
    dailyLog: { date: getTodayKey(), formulasDone: 0, problemsDone: 0, challengeRounds: 0 },
    formulaProgress: {},
    conceptLearned: {},
    exampleViewed: {},
    labCleared: {},
    juniorLessonsCleared: {},
    highschoolLessonsCleared: {},
    blitzBest: { score: 0, maxCombo: 0 },
    sprintBest: { score: 0, count: 0, bestSec: 0 },
    diagnostic: null,
    problemRecords: {},
    drillRecords: {}
  };
}

function createDefaultMeta(firstLearner) {
  return {
    schemaVersion: 3,
    theme: 'light',
    soundEnabled: true,
    pwaGuideDismissed: false,
    aiConfig: {
      enabled: false,
      endpoint: '',
      apiKey: '',
      model: 'deepseek-chat'
    },
    learners: [firstLearner],
    activeLearnerId: firstLearner.id
  };
}

function safeGetJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeSetJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // 隐私模式或配额满时保持内存态可用
  }
}

function normalizeProgress(raw) {
  const base = createDefaultProgress();
  const src = raw && typeof raw === 'object' ? raw : {};
  const merged = {
    ...base,
    activeGrade: src.activeGrade || base.activeGrade,
    streak: { ...base.streak, ...(src.streak || {}) },
    dailyLog: { ...base.dailyLog, ...(src.dailyLog || {}) },
    formulaProgress: src.formulaProgress && typeof src.formulaProgress === 'object' ? src.formulaProgress : {},
    conceptLearned: src.conceptLearned && typeof src.conceptLearned === 'object' ? src.conceptLearned : {},
    exampleViewed: src.exampleViewed && typeof src.exampleViewed === 'object' ? src.exampleViewed : {},
    labCleared: src.labCleared && typeof src.labCleared === 'object' ? src.labCleared : {},
    juniorLessonsCleared: src.juniorLessonsCleared && typeof src.juniorLessonsCleared === 'object' ? src.juniorLessonsCleared : {},
    highschoolLessonsCleared: src.highschoolLessonsCleared && typeof src.highschoolLessonsCleared === 'object' ? src.highschoolLessonsCleared : {},
    blitzBest: { ...base.blitzBest, ...(src.blitzBest || {}) },
    sprintBest: { ...base.sprintBest, ...(src.sprintBest || {}) },
    diagnostic: src.diagnostic && typeof src.diagnostic === 'object' ? src.diagnostic : null,
    problemRecords: src.problemRecords && typeof src.problemRecords === 'object' ? src.problemRecords : {},
    drillRecords: src.drillRecords && typeof src.drillRecords === 'object' ? src.drillRecords : {}
  };
  for (const rec of Object.values(merged.problemRecords)) {
    if (rec && rec.wrongActive === undefined) {
      rec.wrongActive = rec.result !== 'solved';
      rec.consecutiveCorrect = rec.result === 'solved' ? 2 : 0;
    }
  }
  if (merged.dailyLog.date !== getTodayKey()) {
    merged.dailyLog = { date: getTodayKey(), formulasDone: 0, problemsDone: 0, challengeRounds: 0 };
  }
  return merged;
}

function initStore() {
  let meta = safeGetJson(META_KEY);
  if (!meta || !Array.isArray(meta.learners) || meta.learners.length === 0) {
    const first = { id: 'default', name: '同学A', createdAt: Date.now() };
    meta = createDefaultMeta(first);
    const legacy = safeGetJson(LEGACY_V1_KEY);
    if (legacy && typeof legacy === 'object') {
      meta.theme = legacy.theme === 'dark' ? 'dark' : 'light';
      meta.pwaGuideDismissed = Boolean(legacy.pwaGuideDismissed);
      meta.aiConfig = { ...meta.aiConfig, ...(legacy.aiConfig || {}) };
      safeSetJson(LEARNER_KEY_PREFIX + first.id, normalizeProgress(legacy));
    } else {
      safeSetJson(LEARNER_KEY_PREFIX + first.id, createDefaultProgress());
    }
    safeSetJson(META_KEY, meta);
  }
  if (meta.soundEnabled === undefined) meta.soundEnabled = true;
  if (!meta.learners.some((u) => u.id === meta.activeLearnerId)) {
    meta.activeLearnerId = meta.learners[0].id;
  }
  const progress = normalizeProgress(safeGetJson(LEARNER_KEY_PREFIX + meta.activeLearnerId));
  return { meta, progress };
}

let { meta, progress } = initStore();
const listeners = new Set();

function persistAll() {
  safeSetJson(META_KEY, meta);
  safeSetJson(LEARNER_KEY_PREFIX + meta.activeLearnerId, progress);
  const snap = store.getState();
  listeners.forEach((fn) => fn(snap));
}

function touchActivity(type) {
  const today = getTodayKey();
  if (progress.dailyLog.date !== today) {
    progress.dailyLog = { date: today, formulasDone: 0, problemsDone: 0, challengeRounds: 0 };
  }
  if (type === 'formula') progress.dailyLog.formulasDone += 1;
  if (type === 'problem') progress.dailyLog.problemsDone += 1;
  if (type === 'challenge') progress.dailyLog.challengeRounds = (progress.dailyLog.challengeRounds || 0) + 1;

  if (progress.streak.lastDate !== today) {
    progress.streak.count = progress.streak.lastDate === getYesterdayKey() ? progress.streak.count + 1 : 1;
    progress.streak.lastDate = today;
  }
}

export const store = {
  getState() {
    const activeLearner = meta.learners.find((u) => u.id === meta.activeLearnerId) || meta.learners[0];
    return {
      schemaVersion: 3,
      theme: meta.theme,
      soundEnabled: meta.soundEnabled !== false,
      pwaGuideDismissed: meta.pwaGuideDismissed,
      aiConfig: meta.aiConfig,
      learners: meta.learners,
      activeLearner,
      ...progress
    };
  },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  setTheme(theme) {
    meta.theme = theme === 'dark' ? 'dark' : 'light';
    persistAll();
  },

  setSoundEnabled(enabled) {
    meta.soundEnabled = Boolean(enabled);
    persistAll();
  },

  setActiveGrade(gradeId) {
    progress.activeGrade = gradeId;
    persistAll();
  },

  dismissPwaGuide() {
    meta.pwaGuideDismissed = true;
    persistAll();
  },

  /* ---- 河南新高考基础保底分动态评估（45 ~ 115 分，目标 105 分） ---- */
  computeBaseScore({ allFormulas = [], allTopics = [], allProblems = [], allDrills = [], allGaokaoReal = [] }) {
    const fMastered = allFormulas.filter((f) => progress.formulaProgress[f.id]?.status === 'mastered').length;
    const tLearned = allTopics.filter((t) => progress.conceptLearned?.[t.id]).length;
    const pSolved = allProblems.filter((p) => progress.problemRecords[p.id] && !progress.problemRecords[p.id].wrongActive).length;
    const dSolved = allDrills.filter((d) => progress.drillRecords[d.id]?.right && !progress.drillRecords[d.id]?.wrongActive).length;
    const rSolved = allGaokaoReal.filter((r) => progress.drillRecords[r.id]?.right && !progress.drillRecords[r.id]?.wrongActive).length;
    const labsDone = Object.values(progress.labCleared || {}).filter(Boolean).length;
    const juniorLessonsDone = Object.values(progress.juniorLessonsCleared || {}).filter(Boolean).length;
    const highschoolLessonsDone = Object.values(progress.highschoolLessonsCleared || {}).filter(Boolean).length;

    const fPts = allFormulas.length ? (fMastered / allFormulas.length) * 16 : 0;
    const tPts = allTopics.length ? (tLearned / allTopics.length) * 9 : 0;
    const pPts = allProblems.length ? (pSolved / allProblems.length) * 12 : 0;
    const dPts = allDrills.length ? (dSolved / allDrills.length) * 17 : 0;
    const rPts = allGaokaoReal.length ? (rSolved / allGaokaoReal.length) * 8 : 0;
    const lPts = Math.min(7, labsDone) * 1.15;
    const jPts = Math.min(14, juniorLessonsDone) * 0.45;
    const hPts = Math.min(16, highschoolLessonsDone) * 0.6;
    const score = Math.min(115, Math.round(45 + fPts + tPts + pPts + dPts + rPts + lPts + jPts + hPts));
    return { score, target: 105, labsDone, juniorLessonsDone, highschoolLessonsDone, realSolved: rSolved };
  },

  /* ---- 多学习者管理 ---- */
  createLearner(name) {
    const clean = String(name || '').trim() || `同学${meta.learners.length + 1}`;
    const u = { id: genId(), name: clean.slice(0, 16), createdAt: Date.now() };
    meta.learners.push(u);
    meta.activeLearnerId = u.id;
    progress = createDefaultProgress();
    persistAll();
    return u;
  },

  switchLearner(id) {
    if (!meta.learners.some((u) => u.id === id)) return;
    meta.activeLearnerId = id;
    progress = normalizeProgress(safeGetJson(LEARNER_KEY_PREFIX + id));
    persistAll();
  },

  renameLearner(id, name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const u = meta.learners.find((x) => x.id === id);
    if (u) {
      u.name = clean.slice(0, 16);
      persistAll();
    }
  },

  deleteLearner(id) {
    if (meta.learners.length <= 1) return false;
    meta.learners = meta.learners.filter((x) => x.id !== id);
    try {
      localStorage.removeItem(LEARNER_KEY_PREFIX + id);
    } catch {
      // ignore
    }
    if (meta.activeLearnerId === id) {
      meta.activeLearnerId = meta.learners[0].id;
      progress = normalizeProgress(safeGetJson(LEARNER_KEY_PREFIX + meta.activeLearnerId));
    }
    persistAll();
    return true;
  },

  /* ---- 公式、概念、交互实验与排雷记录 ---- */
  markFormula(formulaId, status) {
    const prev = progress.formulaProgress[formulaId];
    const now = Date.now();
    const interval = REVIEW_INTERVAL_MS[status] ?? REVIEW_INTERVAL_MS.fuzzy;
    progress.formulaProgress[formulaId] = {
      status,
      reviewCount: (prev?.reviewCount || 0) + 1,
      nextReviewAt: now + interval,
      updatedAt: now
    };
    touchActivity('formula');
    persistAll();
  },

  markConceptLearned(topicId) {
    progress.conceptLearned[topicId] = true;
    touchActivity('formula');
    persistAll();
  },

  markExampleViewed(exampleId) {
    if (!progress.exampleViewed[exampleId]) {
      progress.exampleViewed[exampleId] = true;
      persistAll();
    }
  },

  markLabCleared(preset) {
    const firstTime = !progress.labCleared[preset];
    progress.labCleared[preset] = true;
    if (firstTime) touchActivity('formula');
    persistAll();
    return firstTime;
  },

  markJuniorLessonCleared(lessonId) {
    if (!progress.juniorLessonsCleared) progress.juniorLessonsCleared = {};
    const firstTime = !progress.juniorLessonsCleared[lessonId];
    progress.juniorLessonsCleared[lessonId] = true;
    if (firstTime) touchActivity('formula');
    persistAll();
    return firstTime;
  },

  markHighschoolLessonCleared(lessonId) {
    if (!progress.highschoolLessonsCleared) progress.highschoolLessonsCleared = {};
    const firstTime = !progress.highschoolLessonsCleared[lessonId];
    progress.highschoolLessonsCleared[lessonId] = true;
    if (firstTime) touchActivity('formula');
    persistAll();
    return firstTime;
  },

  recordBlitz(score, maxCombo) {
    const isRecord = score > (progress.blitzBest?.score || 0);
    progress.blitzBest = {
      score: Math.max(progress.blitzBest?.score || 0, score),
      maxCombo: Math.max(progress.blitzBest?.maxCombo || 0, maxCombo)
    };
    touchActivity('challenge');
    persistAll();
    return isRecord;
  },

  recordDailyChallenge() {
    touchActivity('challenge');
    persistAll();
  },

  saveDiagnostic(report) {
    progress.diagnostic = report;
    touchActivity('challenge');
    persistAll();
  },

  recordSprint(score, usedSec) {
    const prev = progress.sprintBest || { score: 0, count: 0, bestSec: 0 };
    const isHigher = score > prev.score || (score === prev.score && (!prev.bestSec || usedSec < prev.bestSec));
    progress.sprintBest = {
      score: Math.max(prev.score || 0, score),
      count: (prev.count || 0) + 1,
      bestSec: isHigher ? usedSec : prev.bestSec
    };
    touchActivity('challenge');
    persistAll();
  },

  /* ---- 三步破题记录（5 类错因 + 2格血条连对消除） ---- */
  recordProblem(problemId, result, unlockedSteps) {
    const prev = progress.problemRecords[problemId];
    const wasWrong = Boolean(prev?.wrongActive);
    let wrongActive = false;
    let consecutiveCorrect = prev?.consecutiveCorrect || 0;
    let cleared = false;

    if (result === 'solved') {
      if (wasWrong) {
        consecutiveCorrect += 1;
        if (consecutiveCorrect >= 2) {
          wrongActive = false;
          cleared = true;
        } else {
          wrongActive = true;
        }
      } else {
        wrongActive = false;
        consecutiveCorrect = Math.max(2, consecutiveCorrect + 1);
      }
    } else {
      wrongActive = true;
      consecutiveCorrect = 0;
    }

    progress.problemRecords[problemId] = {
      result,
      cause: result === 'solved' ? (prev?.cause || null) : result,
      unlockedSteps,
      attempts: (prev?.attempts || 0) + 1,
      wrongActive,
      consecutiveCorrect,
      updatedAt: Date.now()
    };
    touchActivity('problem');
    persistAll();
    return { wrongActive, consecutiveCorrect, cleared, wasWrong };
  },

  /* ---- 三星刷题记录（5 类错因 + 2格血条连对消除） ---- */
  recordDrill(drillId, isRight, cause = null) {
    const prev = progress.drillRecords[drillId];
    const wasWrong = Boolean(prev?.wrongActive);
    let wrongActive = false;
    let consecutiveCorrect = prev?.consecutiveCorrect || 0;
    let cleared = false;

    if (isRight) {
      if (wasWrong) {
        consecutiveCorrect += 1;
        if (consecutiveCorrect >= 2) {
          wrongActive = false;
          cleared = true;
        } else {
          wrongActive = true;
        }
      } else {
        wrongActive = false;
        consecutiveCorrect = Math.max(2, consecutiveCorrect + 1);
      }
    } else {
      wrongActive = true;
      consecutiveCorrect = 0;
    }

    const now = Date.now();
    const nextReviewAt = wrongActive
      ? (consecutiveCorrect === 1 ? now + 24 * 60 * 60 * 1000 : now)
      : null;

    progress.drillRecords[drillId] = {
      right: isRight,
      cause: isRight ? (prev?.cause || null) : (cause || prev?.cause || 'no_idea'),
      attempts: (prev?.attempts || 0) + 1,
      wrongActive,
      consecutiveCorrect,
      nextReviewAt,
      updatedAt: now
    };
    touchActivity('problem');
    persistAll();
    return { wrongActive, consecutiveCorrect, cleared, wasWrong, nextReviewAt };
  },

  forceKoDrillByVariant(drillId) {
    const prev = progress.drillRecords[drillId] || {};
    progress.drillRecords[drillId] = {
      ...prev,
      right: true,
      wrongActive: false,
      consecutiveCorrect: 2,
      nextReviewAt: null,
      clearedByVariant: true,
      attempts: (prev.attempts || 0) + 1,
      updatedAt: Date.now()
    };
    touchActivity('problem');
    persistAll();
  },

  updateDrillCause(drillId, cause) {
    const rec = progress.drillRecords[drillId];
    if (!rec) return;
    rec.cause = cause;
    persistAll();
  },

  updateAiConfig(partial) {
    meta.aiConfig = { ...meta.aiConfig, ...partial };
    persistAll();
  },

  exportJson() {
    const learnersData = {};
    meta.learners.forEach((u) => {
      learnersData[u.id] = u.id === meta.activeLearnerId
        ? progress
        : normalizeProgress(safeGetJson(LEARNER_KEY_PREFIX + u.id));
    });
    return JSON.stringify(
      {
        app: 'math-tong',
        schemaVersion: 3,
        exportedAt: new Date().toISOString(),
        meta: {
          ...meta,
          aiConfig: { ...meta.aiConfig, apiKey: '' }
        },
        learnersData
      },
      null,
      2
    );
  },

  importJson(rawText) {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('备份文件格式不正确，请选择「数学通」导出的 JSON 备份。');
    }
    if (parsed.app === 'math-tong' && parsed.schemaVersion >= 2 && parsed.meta?.learners && parsed.learnersData) {
      if (!Array.isArray(parsed.meta.learners) || parsed.meta.learners.length === 0) {
        throw new Error('备份文件中缺少学习者列表。');
      }
      meta = {
        ...meta,
        theme: parsed.meta.theme === 'dark' ? 'dark' : 'light',
        soundEnabled: parsed.meta.soundEnabled !== false,
        pwaGuideDismissed: Boolean(parsed.meta.pwaGuideDismissed),
        learners: parsed.meta.learners,
        activeLearnerId: parsed.meta.activeLearnerId || parsed.meta.learners[0].id
      };
      meta.learners.forEach((u) => {
        safeSetJson(LEARNER_KEY_PREFIX + u.id, normalizeProgress(parsed.learnersData[u.id]));
      });
      progress = normalizeProgress(parsed.learnersData[meta.activeLearnerId]);
      persistAll();
      return;
    }
    const payload = parsed.app === 'math-tong' && parsed.data ? parsed.data : parsed;
    if (typeof payload.formulaProgress !== 'object' || typeof payload.problemRecords !== 'object') {
      throw new Error('备份文件格式不正确，请选择「数学通」导出的 JSON 备份。');
    }
    progress = normalizeProgress(payload);
    persistAll();
  },

  resetProgress() {
    progress = createDefaultProgress();
    persistAll();
  }
};
