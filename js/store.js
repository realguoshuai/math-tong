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

export const SRS_INTERVAL_DAYS = [1, 3, 7, 14, 30];
const DAY_MS = 24 * 60 * 60 * 1000;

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
    marblesCleared: {},
    smartScoreBest: {},
    blitzBest: { score: 0, maxCombo: 0 },
    sprintBest: { score: 0, count: 0, bestSec: 0 },
    sprintHistory: [],
    diagnostic: null,
    problemRecords: {},
    drillRecords: {},
    customWrongs: [],
    reviewSchedule: {}
  };
}

function createDefaultMeta(firstLearner) {
  return {
    schemaVersion: 3,
    theme: 'light',
    soundEnabled: false,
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
    marblesCleared: src.marblesCleared && typeof src.marblesCleared === 'object' ? src.marblesCleared : {},
    smartScoreBest: src.smartScoreBest && typeof src.smartScoreBest === 'object' ? src.smartScoreBest : {},
    blitzBest: { ...base.blitzBest, ...(src.blitzBest || {}) },
    sprintBest: { ...base.sprintBest, ...(src.sprintBest || {}) },
    sprintHistory: Array.isArray(src.sprintHistory) ? src.sprintHistory.slice(-20) : [],
    diagnostic: src.diagnostic && typeof src.diagnostic === 'object' ? src.diagnostic : null,
    problemRecords: src.problemRecords && typeof src.problemRecords === 'object' ? src.problemRecords : {},
    drillRecords: src.drillRecords && typeof src.drillRecords === 'object' ? src.drillRecords : {},
    customWrongs: Array.isArray(src.customWrongs) ? src.customWrongs.slice(0, 200) : [],
    reviewSchedule: src.reviewSchedule && typeof src.reviewSchedule === 'object' ? src.reviewSchedule : {}
  };
  const now = Date.now();
  Object.keys(merged.juniorLessonsCleared || {}).forEach((id) => {
    if (merged.juniorLessonsCleared[id] && !merged.reviewSchedule[`lesson:${id}`]) {
      merged.reviewSchedule[`lesson:${id}`] = { kind: 'lesson', id, stage: 0, nextDueAt: now + DAY_MS, lastAt: now, reviews: 0 };
    }
  });
  Object.keys(merged.highschoolLessonsCleared || {}).forEach((id) => {
    if (merged.highschoolLessonsCleared[id] && !merged.reviewSchedule[`lesson:${id}`]) {
      merged.reviewSchedule[`lesson:${id}`] = { kind: 'lesson', id, stage: 0, nextDueAt: now + DAY_MS, lastAt: now, reviews: 0 };
    }
  });
  Object.entries(merged.formulaProgress || {}).forEach(([id, fp]) => {
    if (fp && fp.status === 'mastered' && !merged.reviewSchedule[`formula:${id}`]) {
      merged.reviewSchedule[`formula:${id}`] = {
        kind: 'formula',
        id,
        stage: 1,
        nextDueAt: fp.nextReviewAt || now + 3 * DAY_MS,
        lastAt: fp.updatedAt || now,
        reviews: fp.reviewCount || 1
      };
    }
  });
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
  if (meta.soundEnabled === undefined) meta.soundEnabled = false;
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
      soundEnabled: meta.soundEnabled === true,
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

  /* ---- 河南新高考基础保底分动态评估（45 ~ 115 分，目标 105 分：理解 32 + 平时刷题 26 + 限时实考 12） ---- */
  computeBaseScore({ allFormulas = [], allTopics = [], allProblems = [], allDrills = [], allGaokaoReal = [] } = {}) {
    const fTotal = allFormulas.length || 25;
    const tTotal = allTopics.length || 18;
    const pTotal = allProblems.length || 18;
    const dTotal = allDrills.length || 270;
    const rTotal = allGaokaoReal.length || 30;

    const fMastered = allFormulas.length
      ? allFormulas.filter((f) => progress.formulaProgress[f.id]?.status === 'mastered').length
      : Object.values(progress.formulaProgress || {}).filter((p) => p?.status === 'mastered').length;
    const tLearned = allTopics.length
      ? allTopics.filter((t) => progress.conceptLearned?.[t.id]).length
      : Object.values(progress.conceptLearned || {}).filter(Boolean).length;
    const pSolved = allProblems.length
      ? allProblems.filter((p) => progress.problemRecords[p.id] && !progress.problemRecords[p.id].wrongActive).length
      : Object.values(progress.problemRecords || {}).filter((r) => r && !r.wrongActive).length;
    const dSolved = allDrills.length
      ? allDrills.filter((d) => progress.drillRecords[d.id]?.right && !progress.drillRecords[d.id]?.wrongActive).length
      : Object.entries(progress.drillRecords || {}).filter(([id, r]) => !id.startsWith('gk') && r?.right && !r?.wrongActive).length;
    const rSolved = allGaokaoReal.length
      ? allGaokaoReal.filter((r) => progress.drillRecords[r.id]?.right && !progress.drillRecords[r.id]?.wrongActive).length
      : Object.entries(progress.drillRecords || {}).filter(([id, r]) => id.startsWith('gk') && r?.right && !r?.wrongActive).length;
    const labsDone = Math.min(7, Object.values(progress.labCleared || {}).filter(Boolean).length);
    const juniorLessonsDone = Math.min(14, Object.values(progress.juniorLessonsCleared || {}).filter(Boolean).length);
    const highschoolLessonsDone = Math.min(16, Object.values(progress.highschoolLessonsCleared || {}).filter(Boolean).length);
    const marblesDone = Math.min(6, Object.values(progress.marblesCleared || {}).filter(Boolean).length);
    const bestSmartScore = Math.max(0, ...Object.values(progress.smartScoreBest || {}).map((x) => x?.score || 0));

    // 1) 理解地基（最高 32 分）
    const fPts = Math.min(1, fMastered / fTotal) * 11;
    const tPts = Math.min(1, tLearned / tTotal) * 5.5;
    const lPts = (labsDone / 7) * 4.5;
    const mPts = (marblesDone / 6) * 2;
    const jPts = (juniorLessonsDone / 14) * 3.5;
    const hPts = (highschoolLessonsDone / 16) * 5.5;

    // 2) 平时刷题与真题（最高 26 分）
    const pPts = Math.min(1, pSolved / pTotal) * 8;
    const dPts = Math.min(1, dSolved / dTotal) * 11;
    const rPts = Math.min(1, rSolved / rTotal) * 7;

    // 3) 限时实考检验（最高 12 分：15分钟冲刺 8 分 + SmartScore 熟练度 2 分 + 60秒排雷 2 分）
    const hist = Array.isArray(progress.sprintHistory) ? progress.sprintHistory : [];
    const bestSprint = Math.max(progress.sprintBest?.score || 0, ...hist.map((x) => x.score || 0));
    const recent3 = hist.slice(-3);
    const recentAvg = recent3.length ? recent3.reduce((s, x) => s + (x.score || 0), 0) / recent3.length : bestSprint;
    const effSprint = hist.length ? bestSprint * 0.4 + recentAvg * 0.6 : bestSprint;
    const sprintPts = Math.min(1, effSprint / 41) * 8;
    const smartPts = Math.min(1, bestSmartScore / 80) * 2;
    const blitzPts = Math.min(1, (progress.blitzBest?.score || 0) / 15) * 2;

    const score = Math.min(115, Math.round(45 + fPts + tPts + lPts + mPts + jPts + hPts + pPts + dPts + rPts + sprintPts + smartPts + blitzPts));
    return { score, target: 105, labsDone, juniorLessonsDone, highschoolLessonsDone, marblesDone, bestSmartScore, realSolved: rSolved };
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
    if (!progress.reviewSchedule) progress.reviewSchedule = {};
    const key = `formula:${formulaId}`;
    const existing = progress.reviewSchedule[key];
    const stage = status === 'mastered' ? Math.min(SRS_INTERVAL_DAYS.length - 1, (existing?.stage ?? 0) + (existing ? 1 : 0)) : 0;
    progress.reviewSchedule[key] = {
      kind: 'formula',
      id: formulaId,
      stage,
      nextDueAt: status === 'mastered' ? now + SRS_INTERVAL_DAYS[stage] * DAY_MS : now + DAY_MS,
      lastAt: now,
      reviews: (existing?.reviews || 0) + 1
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
    if (!progress.reviewSchedule) progress.reviewSchedule = {};
    const now = Date.now();
    const key = `lesson:${lessonId}`;
    if (!progress.reviewSchedule[key]) {
      progress.reviewSchedule[key] = { kind: 'lesson', id: lessonId, stage: 0, nextDueAt: now + DAY_MS, lastAt: now, reviews: 0 };
    }
    if (firstTime) touchActivity('formula');
    persistAll();
    return firstTime;
  },

  markHighschoolLessonCleared(lessonId) {
    if (!progress.highschoolLessonsCleared) progress.highschoolLessonsCleared = {};
    const firstTime = !progress.highschoolLessonsCleared[lessonId];
    progress.highschoolLessonsCleared[lessonId] = true;
    if (!progress.reviewSchedule) progress.reviewSchedule = {};
    const now = Date.now();
    const key = `lesson:${lessonId}`;
    if (!progress.reviewSchedule[key]) {
      progress.reviewSchedule[key] = { kind: 'lesson', id: lessonId, stage: 0, nextDueAt: now + DAY_MS, lastAt: now, reviews: 0 };
    }
    if (firstTime) touchActivity('formula');
    persistAll();
    return firstTime;
  },

  markMarbleCleared(levelId) {
    if (!progress.marblesCleared) progress.marblesCleared = {};
    const firstTime = !progress.marblesCleared[levelId];
    progress.marblesCleared[levelId] = true;
    if (firstTime) touchActivity('formula');
    persistAll();
    return firstTime;
  },

  recordSmartScore(scopeKey, score) {
    if (!progress.smartScoreBest) progress.smartScoreBest = {};
    const prev = progress.smartScoreBest[scopeKey] || { score: 0, sessions: 0 };
    const isRecord = score > (prev.score || 0);
    progress.smartScoreBest[scopeKey] = {
      score: Math.max(prev.score || 0, score),
      sessions: (prev.sessions || 0) + 1,
      updatedAt: Date.now()
    };
    touchActivity('challenge');
    persistAll();
    return isRecord;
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

  recordSprint(score, usedSec, { id = null, mode = 'real' } = {}) {
    if (!Array.isArray(progress.sprintHistory)) progress.sprintHistory = [];
    const entryId = id || `sp_${Date.now().toString(36)}`;
    const existingIdx = progress.sprintHistory.findIndex((x) => x.id === entryId);
    const isUpdate = existingIdx >= 0;

    if (isUpdate) {
      progress.sprintHistory[existingIdx] = {
        ...progress.sprintHistory[existingIdx],
        score,
        usedSec
      };
    } else {
      progress.sprintHistory.push({
        id: entryId,
        score,
        max: 41,
        usedSec,
        mode,
        at: Date.now()
      });
      if (progress.sprintHistory.length > 20) {
        progress.sprintHistory = progress.sprintHistory.slice(-20);
      }
    }

    const prev = progress.sprintBest || { score: 0, count: 0, bestSec: 0 };
    const histMax = progress.sprintHistory.reduce((m, x) => Math.max(m, x.score || 0), 0);
    const bestScore = Math.max(prev.score || 0, histMax, score);
    const isHigher = score > (prev.score || 0) || (score === bestScore && (!prev.bestSec || usedSec < prev.bestSec));
    progress.sprintBest = {
      score: bestScore,
      count: isUpdate ? Math.max(1, prev.count || 1) : (prev.count || 0) + 1,
      bestSec: isHigher ? usedSec : prev.bestSec
    };
    if (!isUpdate) touchActivity('challenge');
    persistAll();
    return entryId;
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
    if (!progress.reviewSchedule) progress.reviewSchedule = {};
    if (cleared) {
      progress.reviewSchedule[`drill:${drillId}`] = {
        kind: 'drill',
        id: drillId,
        stage: 1,
        nextDueAt: now + SRS_INTERVAL_DAYS[1] * DAY_MS,
        lastAt: now,
        reviews: 1
      };
    } else if (!isRight) {
      progress.reviewSchedule[`drill:${drillId}`] = {
        kind: 'drill',
        id: drillId,
        stage: 0,
        nextDueAt: now + DAY_MS,
        lastAt: now,
        reviews: (progress.reviewSchedule[`drill:${drillId}`]?.reviews || 0)
      };
    }
    touchActivity('problem');
    persistAll();
    return { wrongActive, consecutiveCorrect, cleared, wasWrong, nextReviewAt };
  },

  /* ---- 校内拍照错题管理（元数据存本机，照片存 IndexedDB） ---- */
  addCustomWrong({ id, title, chapterId = 'g1-ch1', cause = 'no_idea', note = '', answer = '', hasImage = false } = {}) {
    if (!Array.isArray(progress.customWrongs)) progress.customWrongs = [];
    const now = Date.now();
    const item = {
      id: id || `cw_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: String(title || '校内拍照错题').trim().slice(0, 60),
      chapterId,
      cause,
      note: String(note || '').trim().slice(0, 500),
      answer: String(answer || '').trim().slice(0, 200),
      hasImage: Boolean(hasImage),
      wrongActive: true,
      consecutiveCorrect: 0,
      nextReviewAt: now,
      createdAt: now,
      updatedAt: now
    };
    progress.customWrongs.unshift(item);
    if (!progress.reviewSchedule) progress.reviewSchedule = {};
    progress.reviewSchedule[`custom:${item.id}`] = {
      kind: 'custom',
      id: item.id,
      stage: 0,
      nextDueAt: now + DAY_MS,
      lastAt: now,
      reviews: 0
    };
    touchActivity('problem');
    persistAll();
    return item;
  },

  recordCustomWrongAttempt(id, isRight) {
    if (!Array.isArray(progress.customWrongs)) return null;
    const item = progress.customWrongs.find((x) => x.id === id);
    if (!item) return null;
    const now = Date.now();
    const wasWrong = Boolean(item.wrongActive);
    let cleared = false;
    if (isRight) {
      item.consecutiveCorrect = (item.consecutiveCorrect || 0) + 1;
      if (item.consecutiveCorrect >= 2) {
        item.wrongActive = false;
        cleared = true;
      } else {
        item.wrongActive = true;
        item.nextReviewAt = now + DAY_MS;
      }
    } else {
      item.wrongActive = true;
      item.consecutiveCorrect = 0;
      item.nextReviewAt = now;
    }
    item.updatedAt = now;
    if (progress.reviewSchedule?.[`custom:${id}`]) {
      progress.reviewSchedule[`custom:${id}`].stage = cleared ? 1 : 0;
      progress.reviewSchedule[`custom:${id}`].nextDueAt = now + (cleared ? 3 * DAY_MS : DAY_MS);
      progress.reviewSchedule[`custom:${id}`].lastAt = now;
    }
    touchActivity('problem');
    persistAll();
    return { wrongActive: item.wrongActive, consecutiveCorrect: item.consecutiveCorrect, cleared, wasWrong };
  },

  deleteCustomWrong(id) {
    if (!Array.isArray(progress.customWrongs)) return;
    progress.customWrongs = progress.customWrongs.filter((x) => x.id !== id);
    if (progress.reviewSchedule) delete progress.reviewSchedule[`custom:${id}`];
    persistAll();
  },

  /* ---- 遗忘曲线每日回炉（SRS 1/3/7/14/30天） ---- */
  getDueReviews(now = Date.now()) {
    const sched = progress.reviewSchedule || {};
    return Object.entries(sched)
      .map(([key, item]) => ({ key, ...item }))
      .filter((item) => item && item.id && item.nextDueAt <= now)
      .sort((a, b) => a.nextDueAt - b.nextDueAt);
  },

  getReviewSummary(now = Date.now()) {
    const sched = progress.reviewSchedule || {};
    const all = Object.entries(sched)
      .map(([key, item]) => ({ key, ...item }))
      .filter((item) => item && item.id);
    const due = all.filter((item) => item.nextDueAt <= now);
    const upcoming = all
      .filter((item) => item.nextDueAt > now)
      .sort((a, b) => a.nextDueAt - b.nextDueAt);
    const nextDueDays = upcoming.length
      ? Math.max(1, Math.ceil((upcoming[0].nextDueAt - now) / DAY_MS))
      : null;
    return { dueCount: due.length, totalScheduled: all.length, nextDueDays, allSorted: [...due, ...upcoming] };
  },

  recordReviewResult(key, passed, now = Date.now()) {
    if (!progress.reviewSchedule) progress.reviewSchedule = {};
    const cur = progress.reviewSchedule[key];
    if (!cur) return null;
    const nextStage = passed
      ? Math.min(SRS_INTERVAL_DAYS.length - 1, (cur.stage ?? 0) + 1)
      : 0;
    const intervalDays = SRS_INTERVAL_DAYS[nextStage];
    const nextDueAt = now + intervalDays * DAY_MS;
    progress.reviewSchedule[key] = {
      ...cur,
      stage: nextStage,
      nextDueAt,
      lastAt: now,
      reviews: (cur.reviews || 0) + 1
    };
    if (cur.kind === 'formula' && progress.formulaProgress[cur.id]) {
      progress.formulaProgress[cur.id].status = passed ? 'mastered' : 'fuzzy';
      progress.formulaProgress[cur.id].nextReviewAt = nextDueAt;
    }
    touchActivity('challenge');
    persistAll();
    return { stage: nextStage, intervalDays, nextDueAt };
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

  exportSyncCode() {
    const json = this.exportJson();
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `MT1:${btoa(bin)}`;
  },

  importSyncCode(rawCode) {
    const clean = String(rawCode || '').trim().replace(/\s+/g, '');
    if (!clean.startsWith('MT1:')) {
      throw new Error('口令格式不正确，请粘贴以 MT1: 开头的完整进度口令');
    }
    const b64 = clean.slice(4);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const text = new TextDecoder().decode(bytes);
    this.importJson(text);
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
        soundEnabled: parsed.meta.soundEnabled === true,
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
