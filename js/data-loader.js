/**
 * 按需数据加载器与内存索引
 */

const cache = {
  catalog: null,
  juniorList: null,
  juniorMap: new Map(),
  formulasByGrade: new Map(),
  problemsByGrade: new Map(),
  formulaMap: new Map(),
  problemMap: new Map(),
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
    const [catalog, juniorList] = await Promise.all([
      fetchJson('./data/catalog.json'),
      fetchJson('./data/junior-bridge.json')
    ]);
    cache.catalog = catalog;
    cache.juniorList = juniorList;
    juniorList.forEach((item) => cache.juniorMap.set(item.id, item));
    catalog.grades.forEach((g) => {
      g.chapters.forEach((ch) => {
        cache.chapterMap.set(ch.id, { ...ch, gradeId: g.id, gradeLabel: g.label });
      });
    });
  }
  return { catalog: cache.catalog, juniorList: cache.juniorList };
}

export async function loadGradeData(gradeId) {
  await initCoreData();
  const grade = cache.catalog.grades.find((g) => g.id === gradeId);
  if (!grade) return { formulas: [], problems: [] };

  if (!cache.formulasByGrade.has(gradeId)) {
    const [formulaChunks, problemChunks] = await Promise.all([
      Promise.all(grade.formulaFiles.map(fetchJson)),
      Promise.all(grade.problemFiles.map(fetchJson))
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
    allProblems: Array.from(cache.problemMap.values())
  };
}

export function getCatalog() {
  return cache.catalog;
}

export function getJuniorList() {
  return cache.juniorList || [];
}

export function getJuniorById(id) {
  return cache.juniorMap.get(id) || null;
}

export function getFormulaById(id) {
  return cache.formulaMap.get(id) || null;
}

export function getChapterMeta(chapterId) {
  return cache.chapterMap.get(chapterId) || null;
}
