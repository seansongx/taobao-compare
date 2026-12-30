import fs from 'node:fs/promises';
import path from 'node:path';
import { matchShop } from './shop-match.js';

// 先写临时文件再替换，避免别处读到写了一半的内容
export async function writeJson(file, value) {
  await fs.writeFile(`${file}.tmp`, JSON.stringify(value, null, 2));
  for (let i = 0; ; i++) {
    try {
      return await fs.rename(`${file}.tmp`, file);
    } catch (error) {
      // Windows 上目标文件正被读取时会替换失败，稍等再试
      if (i >= 40 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

// 搜索一家店并保存结果；被登录或验证拦住时返回 reason，不写文件
export async function collectShop(taobao, keyword, shop, resultsDir) {
  const { reason, cards, noLink } = await taobao.search(keyword, shop);
  if (reason) return { reason };
  const { matched, similar, found } = matchShop(cards, shop);
  if (matched.length > 0) {
    await fs.mkdir(resultsDir, { recursive: true });
    const file = path.join(resultsDir, `${`${keyword}-${shop}`.replace(/[\\/:*?"<>|]/g, '_')}.json`);
    const result = { keyword, shop, time: new Date().toISOString(), matched, similar, found, cards };
    await writeJson(file, result);
  }
  return { total: cards.length, matched, similar, found, noLink };
}
