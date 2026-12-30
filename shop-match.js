const loose = (s) => s.normalize('NFKC').replace(/\s+/g, '').toLowerCase();

// 只有店名逐字一致才算匹配；仅大小写、空格或全半角不同的列为 similar，需人工确认
export function matchShop(cards, shop) {
  const counts = new Map();
  for (const c of cards) counts.set(c.shop, (counts.get(c.shop) ?? 0) + 1);
  const found = [...counts].sort((a, b) => b[1] - a[1]);
  return {
    matched: cards.filter((c) => c.shop === shop),
    similar: found.map(([name]) => name).filter((n) => n !== shop && loose(n) === loose(shop)),
    found,
  };
}
