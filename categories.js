// 分类规则：每个关键词一份 JSON，由用户的 AI 助手根据商品标题生成。只做文字匹配，不执行规则里的任何代码
import fs from 'node:fs/promises';
import path from 'node:path';

export const UNKNOWN = '未标明';

export const safeName = (s) => s.replace(/[\\/:*?"<>|]/g, '_');
const normalize = (s) => s.normalize('NFKC').toLowerCase();

// 英文和数字按整词匹配，避免 8g 匹配到 128g、5kg 匹配到 1.5kg
function toRegExp(word) {
  const w = normalize(word.trim());
  const before = /^\d/.test(w) ? '(?<![\\d.])' : /^[a-z]/.test(w) ? '(?<![a-z])' : '';
  const after = /\d$/.test(w) ? '(?!\\.?\\d)' : /[a-z]$/.test(w) ? '(?![a-z])' : '';
  return new RegExp(before + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + after);
}

// 返回整理后的分类；格式不对时抛出能直接看懂的错误
export function validateCategories(input) {
  const fail = (message) => { throw new Error(`分类规则有误：${message}`); };
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const checkKeys = (v, allowed, where) => {
    if (!isObject(v)) fail(`${where} 应该是对象`);
    for (const k of Object.keys(v)) if (!allowed.includes(k)) fail(`${where} 不支持字段 ${k}`);
  };
  const checkName = (name, where, used) => {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 16) fail(`${where} 的 name 应为 1-16 个字`);
    if (name.trim() === UNKNOWN) fail(`${where} 不能叫“${UNKNOWN}”，没匹配上的会自动归入`);
    if (used.has(name.trim())) fail(`名称重复：${name.trim()}`);
    used.add(name.trim());
    return name.trim();
  };
  const checkWords = (words, where) => {
    if (!Array.isArray(words) || words.length > 40) fail(`${where} 应为最多 40 个词的数组`);
    for (const w of words) if (typeof w !== 'string' || !w.trim() || w.length > 30) fail(`${where} 里的词应为 1-30 个字`);
    return words.map((w) => w.trim());
  };

  checkKeys(input, ['groups'], '最外层');
  if (!Array.isArray(input.groups) || input.groups.length < 1 || input.groups.length > 6) fail('groups 应有 1-6 组');
  const groupNames = new Set();
  return {
    groups: input.groups.map((g, i) => {
      checkKeys(g, ['name', 'match', 'options'], `第 ${i + 1} 组`);
      const name = checkName(g.name, `第 ${i + 1} 组`, groupNames);
      const match = g.match ?? 'any';
      if (!['any', 'all'].includes(match)) fail(`“${name}”的 match 只能是 any 或 all`);
      if (!Array.isArray(g.options) || g.options.length < 1 || g.options.length > 15) fail(`“${name}”的 options 应有 1-15 项`);
      const optionNames = new Set();
      const options = g.options.map((o, j) => {
        const where = `“${name}”第 ${j + 1} 项`;
        checkKeys(o, ['name', 'include', 'exclude'], where);
        const include = checkWords(o.include, `${where} 的 include`);
        if (include.length === 0) fail(`${where} 的 include 不能为空`);
        return { name: checkName(o.name, where, optionNames), include, exclude: checkWords(o.exclude ?? [], `${where} 的 exclude`) };
      });
      return { name, match, options };
    }),
  };
}

export async function readRules(file) {
  const text = await fs.readFile(file, 'utf8');
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`分类规则不是有效的 JSON：${error.message}`);
  }
  return validateCategories(data);
}

// 项目不内置任何分类，没有规则时返回空分类
export async function loadCategories(keyword, dataDir) {
  try {
    return await readRules(path.join(dataDir, 'categories', `${safeName(keyword)}.json`));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { groups: [] };
  }
}

export async function saveCategories(keyword, dataDir, rules) {
  const file = path.join(dataDir, 'categories', `${safeName(keyword)}.json`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(rules, null, 2)}\n`);
  return file;
}

// 返回 (标题) => { 组名: [选项名] }
export function createTagger({ groups }) {
  const compiled = groups.map((g) => ({
    name: g.name,
    options: g.options.map((o) => ({ name: o.name, include: o.include.map(toRegExp), exclude: o.exclude.map(toRegExp) })),
  }));
  return (title) => {
    const t = normalize(title);
    return Object.fromEntries(compiled.map((g) => {
      const names = g.options.filter((o) => o.include.some((re) => re.test(t)) && !o.exclude.some((re) => re.test(t))).map((o) => o.name);
      return [g.name, names.length ? names : [UNKNOWN]];
    }));
  };
}

// selected: { 组名: [选项名] }。组与组之间同时满足；组内 any 满足其一，all 全部满足
export function matchesTags(product, groups, selected) {
  return groups.every((g) => {
    const want = selected[g.name] ?? [];
    if (want.length === 0) return true;
    const has = (name) => product.tags[g.name].includes(name);
    return g.match === 'all' ? want.every(has) : want.some(has);
  });
}
