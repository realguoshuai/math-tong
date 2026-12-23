/**
 * 按需数据加载器与内存索引（v1.9.0：五册 18 主题 + 30 节互动微课 + 30 道排雷题 + 30 道新高考Ⅰ卷保分真题 + 自学指南）
 */

const cache = {
  catalog: null,
  juniorList: null,
  juniorLessons: null,
  highschoolLessons: null,
  gaokaoReal: null,
  learnGuide: null,
  traps: null,
  juniorMap: new Map(),
  juniorLessonMap: new Map(),
  juniorLessonByRefMap: new Map(),
  highschoolLessonMap: new Map(),
  highschoolLessonByFormulaMap: new Map(),
  gaokaoRealMap: new Map(),
  formulasByGrade: new Map(),
  problemsByGrade: new Map(),
  topicsByGrade: new Map(),
  formulaMap: new Map(),
  problemMap: new Map(),
  topicMap: new Map(),
  topicByChapterMap: new Map(),
  exampleMap: new Map(),
  drillMap: new Map(),
  chapterMap: new Map(),
  allLoaded: false
};

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`数据加载失败: ${path} (${res.status})`);
  return res.json();
}

export async function initCoreData() {
  if (!cache.catalog) {
    const [catalog, juniorList, juniorLessons, highschoolLessons, gaokaoReal] = await Promise.all([
      fetchJson('./data/catalog.json'),
      fetchJson('./data/junior-bridge.json'),
      fetchJson('./data/junior-lessons.json'),
      fetchJson('./data/highschool-lessons.json'),
      fetchJson('./data/gaokao-real.json')
    ]);
    cache.catalog = catalog;
    cache.juniorList = juniorList;
    cache.juniorLessons = juniorLessons;
    cache.highschoolLessons = highschoolLessons;
    cache.gaokaoReal = gaokaoReal;
    juniorList.forEach((item) => cache.juniorMap.set(item.id, item));
    juniorLessons.forEach((lesson) => {
      cache.juniorLessonMap.set(lesson.id, lesson);
      (lesson.juniorRefs || []).forEach((refId) => {
        cache.juniorLessonByRefMap.set(refId, lesson);
      });
    });
    highschoolLessons.forEach((lesson) => {
      cache.highschoolLessonMap.set(lesson.id, lesson);
      (lesson.formulaRefs || []).forEach((fId) => {
        cache.highschoolLessonByFormulaMap.set(fId, lesson);
      });
    });
    gaokaoReal.forEach((q) => {
      cache.gaokaoRealMap.set(q.id, q);
    });
    catalog.grades.forEach((g) => {
      g.chapters.forEach((ch) => {
        cache.chapterMap.set(ch.id, { ...ch, gradeId: g.id, gradeLabel: g.label });
      });
    });
  }
  return {
    catalog: cache.catalog,
    juniorList: cache.juniorList,
    juniorLessons: cache.juniorLessons,
    highschoolLessons: cache.highschoolLessons,
    gaokaoReal: cache.gaokaoReal
  };
}

export async function loadGradeLight(gradeId) {
  await initCoreData();
  const grade = cache.catalog.grades.find((g) => g.id === gradeId);
  if (!grade) return { formulas: [], problems: [] };

  if (!cache.formulasByGrade.has(gradeId)) {
    const [formulaChunks, problemChunks] = await Promise.all([
      Promise.all((grade.formulaFiles || []).map(fetchJson)),
      Promise.all((grade.problemFiles || []).map(fetchJson))
    ]);
    const formulas = formulaChunks.flat();
    const problems = problemChunks.flat();
    cache.formulasByGrade.set(gradeId, formulas);
    cache.problemsByGrade.set(gradeId, problems);
    formulas.forEach((f) => cache.formulaMap.set(f.id, f));
    problems.forEach((p) => cache.problemMap.set(p.id, p));
  }

  return {
    formulas: cache.formulasByGrade.get(gradeId) || [],
    problems: cache.problemsByGrade.get(gradeId) || []
  };
}

export async function loadGradeData(gradeId) {
  const { formulas, problems } = await loadGradeLight(gradeId);
  const grade = cache.catalog.grades.find((g) => g.id === gradeId);
  if (!grade) return { formulas: [], problems: [], topics: [] };

  if (!cache.topicsByGrade.has(gradeId)) {
    const topicChunks = await Promise.all((grade.topicFiles || []).map(fetchJson));
    const topics = topicChunks.flat();
    cache.topicsByGrade.set(gradeId, topics);
    topics.forEach((t) => {
      cache.topicMap.set(t.id, t);
      cache.topicByChapterMap.set(t.chapterId, t);
      (t.examples || []).forEach((ex) => cache.exampleMap.set(ex.id, ex));
      (t.drills || []).forEach((dr) => cache.drillMap.set(dr.id, dr));
    });
    grade.chapters.forEach((ch) => {
      if (ch.topicId && cache.topicMap.has(ch.topicId) && !cache.topicByChapterMap.has(ch.id)) {
        cache.topicByChapterMap.set(ch.id, cache.topicMap.get(ch.topicId));
      }
    });
  }

  return {
    formulas,
    problems,
    topics: cache.topicsByGrade.get(gradeId) || []
  };
}

export async function loadAllGrades() {
  await initCoreData();
  if (!cache.allLoaded) {
    await Promise.all(cache.catalog.grades.map((g) => loadGradeData(g.id)));
    cache.allLoaded = true;
  }
  return {
    catalog: cache.catalog,
    juniorList: cache.juniorList,
    allFormulas: Array.from(cache.formulaMap.values()),
    allProblems: Array.from(cache.problemMap.values()),
    allTopics: Array.from(cache.topicMap.values()),
    allExamples: Array.from(cache.exampleMap.values()),
    allDrills: Array.from(cache.drillMap.values()),
    allGaokaoReal: cache.gaokaoReal || []
  };
}

export async function loadTraps() {
  if (!cache.traps) {
    cache.traps = await fetchJson('./data/traps.json');
  }
  return cache.traps;
}

export async function loadLearnGuide() {
  if (!cache.learnGuide) {
    cache.learnGuide = await fetchJson('./data/learn-guide.json');
  }
  return cache.learnGuide;
}

export function getCatalog() { return cache.catalog; }
export function getJuniorList() { return cache.juniorList || []; }
export function getJuniorById(id) { return cache.juniorMap.get(id) || null; }
export function getJuniorLessons() { return cache.juniorLessons || []; }
export function getJuniorLessonById(id) { return cache.juniorLessonMap.get(id) || null; }
export function getJuniorLessonByRef(juniorId) { return cache.juniorLessonByRefMap.get(juniorId) || null; }
export function getHighschoolLessons(gradeId = null) {
  const list = cache.highschoolLessons || [];
  return gradeId ? list.filter((l) => l.grade === gradeId) : list;
}
export function getHighschoolLessonById(id) { return cache.highschoolLessonMap.get(id) || null; }
export function getHighschoolLessonByFormula(formulaId) { return cache.highschoolLessonByFormulaMap.get(formulaId) || null; }
export function getGaokaoReal() { return cache.gaokaoReal || []; }
export function getGaokaoRealById(id) { return cache.gaokaoRealMap.get(id) || null; }
export function getFormulaById(id) { return cache.formulaMap.get(id) || null; }
export function getTopicById(id) { return cache.topicMap.get(id) || null; }
export function getTopicByChapterId(chapterId) { return cache.topicByChapterMap.get(chapterId) || null; }
export function getExampleById(id) { return cache.exampleMap.get(id) || null; }
export function getDrillById(id) { return cache.drillMap.get(id) || cache.gaokaoRealMap.get(id) || null; }
export function getChapterMeta(chapterId) { return cache.chapterMap.get(chapterId) || null; }
