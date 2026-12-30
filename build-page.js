// 用法：node build-page.js [关键词]，默认 牛仔裤
// 合并该关键词的采集结果，生成可直接双击打开的网页，不访问淘宝
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = import.meta.dirname;

// 只按标题文字判断，一款可以有多个标签；都没写的归为“未分类”
const FIT_RULES = [
  ['直筒', /直筒|straight/i],
  ['宽松', /宽松|气球|baggy|loose|relaxed/i],
  ['阔腿/廓形', /阔腿|阔感|宽腿|廓形|弯刀|wide/i],
  ['修身', /修身|紧身|slim|skinny/i],
  ['锥形', /锥|taper/i],
  ['微喇/靴形', /喇叭|微喇|靴形|bootcut|flare/i],
];

function classifyFits(t) {
  const fits = FIT_RULES.filter(([, re]) => re.test(t)).map(([name]) => name);
  return fits.length ? fits : ['未分类'];
}

function classifyGender(t) {
  if (/童|婴儿|宝宝/.test(t)) return '童装';
  const men = t.includes('男');
  const women = t.includes('女');
  if (men && women) return '男女同款';
  return men ? '男款' : women ? '女款' : '未标明';
}

function parseSales(raw) {
  const m = raw.match(/([\d.]+)(万?)\+?人付款/);
  return m ? { salesText: m[0], sales: parseFloat(m[1]) * (m[2] ? 10000 : 1) } : { salesText: '', sales: 0 };
}

export async function readResults(resultsDir) {
  const files = await fs.readdir(resultsDir).catch(() => []);
  const texts = await Promise.all(files.filter((f) => f.endsWith('.json')).map((f) => fs.readFile(path.join(resultsDir, f), 'utf8')));
  return texts.map((t) => JSON.parse(t)).filter((r) => r.cards.some((c) => c.shop === r.shop));
}

export async function getProducts(keyword, resultsDir) {
  const products = new Map();
  for (const { shop, time, cards } of (await readResults(resultsDir)).filter((r) => r.keyword === keyword)) {
    for (const c of cards) {
      if (c.shop !== shop || !c.id) continue;
      const old = products.get(c.id);
      if (old && old.time >= time) continue;
      products.set(c.id, {
        id: c.id,
        title: c.title,
        shop: c.shop,
        price: c.price,
        priceNotes: c.rawText.match(/优惠后|补贴后|券后|淘金币已抵[\d.]+元/g) ?? [],
        ...parseSales(c.rawText),
        fits: classifyFits(c.title),
        gender: classifyGender(c.title),
        image: c.image,
        url: c.url,
        time,
      });
    }
  }
  return [...products.values()];
}

export async function renderPage(keyword, resultsDir, shops = []) {
  const products = await getProducts(keyword, resultsDir);
  const embed = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const template = await fs.readFile(path.join(ROOT, 'page.template.html'), 'utf8');
  const html = template
    .replace('/*DATA*/[]', () => embed(products))
    .replace('/*KEYWORD*/""', () => embed(keyword))
    .replace('/*AVATARS*/{}', () => embed(Object.fromEntries(shops.filter((s) => s.avatar).map((s) => [s.name, s.avatar]))));
  return { html, count: products.length };
}

if (import.meta.main) {
  const keyword = process.argv[2]?.trim() || '牛仔裤';
  const shops = await fs.readFile(path.join(ROOT, 'shops.json'), 'utf8').then(JSON.parse, () => []);
  const { html, count } = await renderPage(keyword, path.join(ROOT, 'results'), shops);
  const name = keyword === '牛仔裤' ? '对比.html' : `对比-${keyword.replace(/[\\/:*?"<>|]/g, '_')}.html`;
  await fs.writeFile(path.join(ROOT, name), html);
  console.log(`已生成 ${name}，共 ${count} 款`);
}
