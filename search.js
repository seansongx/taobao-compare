// 用法：node search.js 关键词 完整店名 [完整店名...]
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { collectShop } from './collect.js';
import { createTaobao } from './taobao.js';

const [keyword, ...shops] = process.argv.slice(2).map((s) => s.trim());
if (!keyword || shops.length === 0) {
  console.error('用法：node search.js 关键词 完整店名 [完整店名...]');
  process.exit(1);
}

const ROOT = import.meta.dirname;
const taobao = createTaobao(path.join(ROOT, '.browser-profile'));
try {
  for (const [index, shop] of shops.entries()) {
    if (index > 0) await sleep(3000);
    const r = await collectShop(taobao, keyword, shop, path.join(ROOT, 'results'));
    if (r.reason) {
      console.log(`[${shop}] 停止：${r.reason}`);
      process.exitCode = 2;
      break;
    }
    console.log(`[${shop}] 第一页 ${r.total} 款，店名完全一致 ${r.matched.length} 款`);
    console.log(`  查到的店名：${r.found.map(([name, n]) => `${name || '(空)'} x${n}`).join(' | ')}`);
    if (r.noLink > 0) console.log(`  警告：有 ${r.noLink} 款没找到链接，已漏读`);
    if (r.similar.length > 0) console.log(`  写法不同，未计入，请确认：${r.similar.join(' | ')}`);
    if (r.matched.length === 0) console.log('  没有完全一致的店铺，未保存，请核对店名');
    for (const c of r.matched) console.log(`  ¥${c.price}  ${c.title}  ${c.url}`);
  }
} finally {
  await taobao.close();
}
