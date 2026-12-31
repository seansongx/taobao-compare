// 用法：node build-page.js <关键词>
// 合并该关键词的采集结果，生成可直接双击打开的网页，不访问淘宝
import fs from 'node:fs/promises';
import path from 'node:path';
import { createTagger, loadCategories, safeName } from './categories.js';

const ROOT = import.meta.dirname;

function parseSales(raw) {
  const m = raw.match(/([\d.]+)(万?)\+?人付款/);
  return m ? { salesText: m[0], sales: parseFloat(m[1]) * (m[2] ? 10000 : 1) } : { salesText: '', sales: 0 };
}

export async function readResults(resultsDir) {
  const files = await fs.readdir(resultsDir).catch(() => []);
  const texts = await Promise.all(files.filter((f) => f.endsWith('.json')).map((f) => fs.readFile(path.join(resultsDir, f), 'utf8')));
  return texts.map((t) => JSON.parse(t)).filter((r) => r.cards.some((c) => c.shop === r.shop));
}

export async function getProducts(keyword, dataDir) {
  const { groups } = await loadCategories(keyword, dataDir);
  const tag = createTagger({ groups });
  const products = new Map();
  for (const { shop, time, cards } of (await readResults(path.join(dataDir, 'results'))).filter((r) => r.keyword === keyword)) {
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
        tags: tag(c.title),
        image: c.image,
        url: c.url,
        time,
      });
    }
  }
  return { products: [...products.values()], groups };
}

export async function renderPage(keyword, dataDir, shops = []) {
  const { products, groups } = await getProducts(keyword, dataDir);
  const embed = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const template = await fs.readFile(path.join(ROOT, 'page.template.html'), 'utf8');
  const html = template
    .replace('/*DATA*/[]', () => embed(products))
    .replace('/*KEYWORD*/""', () => embed(keyword))
    .replace('/*GROUPS*/[]', () => embed(groups.map(({ name, match, options }) => ({ name, match, options: options.map((o) => o.name) }))))
    .replace('/*AVATARS*/{}', () => embed(Object.fromEntries(shops.filter((s) => s.avatar).map((s) => [s.name, s.avatar]))));
  return { html, count: products.length };
}

if (import.meta.main) {
  const keyword = process.argv[2]?.trim();
  if (!keyword) {
    console.error('用法：node build-page.js <关键词>');
    process.exit(1);
  }
  const shops = await fs.readFile(path.join(ROOT, 'shops.json'), 'utf8').then(JSON.parse, () => []);
  const { html, count } = await renderPage(keyword, ROOT, shops);
  const name = `对比-${safeName(keyword)}.html`;
  await fs.writeFile(path.join(ROOT, name), html);
  console.log(`已生成 ${name}，共 ${count} 款`);
}
