// 操作淘宝页面：全程共用一个有窗口的浏览器。遇到登录页或验证页只返回原因，由用户处理
import path from 'node:path';
import { chromium } from 'patchright';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function blockedReason(page) {
  if (/login\.(taobao|tmall)\.com/.test(page.url())) return '需要登录';
  if (page.frames().some((f) => /\/punish|captcha/i.test(f.url()))) return '出现验证';
  return null;
}

// 以卡片上的店名元素为准找商品，不依赖链接格式（部分商品用的是跳转链接）
function readCards() {
  const text = (el, name) => el.querySelector(`[class*="${name}--"]`)?.innerText.trim() ?? '';
  const seen = new Set();
  const cards = [];
  let noLink = 0;
  for (const shopEl of document.querySelectorAll('[class*="shopNameText--"]')) {
    const a = shopEl.closest('a[id^="item_id_"]') ?? shopEl.closest('a[href*="item.htm"]') ?? shopEl.closest('a[href]');
    if (!a) {
      noLink++;
      continue;
    }
    const link = new URL(a.href);
    const isItem = link.pathname.endsWith('/item.htm');
    const id = (isItem && link.searchParams.get('id')) || a.id.match(/^item_id_(\d+)$/)?.[1] || null;
    const key = id ?? a.href;
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({
      id,
      title: text(a, 'title') || text(a, 'Title'),
      price: parseFloat(text(a, 'priceInt') + text(a, 'priceFloat')) || null,
      shop: shopEl.innerText.trim(),
      image: a.querySelector('img')?.src ?? '',
      linkHost: link.hostname,
      url: id ? `https://${isItem ? link.hostname : 'item.taobao.com'}/item.htm?id=${id}` : a.href,
      rawText: a.innerText,
    });
  }
  return { cards, noLink };
}

// 关注页没有店铺链接，用“xx前关注”这行文字定位，店名是它上方的第一行
function readFollowed() {
  const linesOf = (el) => el.innerText.split('\n').map((s) => s.trim()).filter(Boolean);
  const shops = new Map();
  for (const el of document.querySelectorAll('body *')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.data).join('').trim();
    if (!/(前|天|日|刚刚)关注$/.test(own)) continue;
    let box = el;
    while (box.parentElement && /^(最近买过.*|\||.*关注)$/.test(linesOf(box)[0] ?? '|')) box = box.parentElement;
    const [name, ...info] = linesOf(box);
    if (!name || shops.has(name)) continue;
    // 头像是店名旁边的小方图；限制大小和位置，避免误取下面的商品图
    const row = el.getBoundingClientRect();
    let avatar = '';
    for (let p = box, i = 0; p && i < 5 && !avatar; p = p.parentElement, i++) {
      const img = [...p.querySelectorAll('img')].find((m) => {
        const r = m.getBoundingClientRect();
        return r.width >= 20 && r.width <= 120 && Math.abs(r.width - r.height) < 6 && r.right <= row.left + 10 && r.top < row.bottom && r.bottom > row.top - 60;
      });
      if (/^https?:/.test(img?.src ?? '')) avatar = img.src.replace(/^http:/, 'https:');
    }
    shops.set(name, { name, info: info.slice(0, 3).join(' '), avatar });
  }
  return [...shops.values()];
}

const FOLLOWED_URL = 'https://i.taobao.com/my_itaobao/subscription';
const isTaobaoHost = (host) => /(^|\.)(taobao|tmall)\.com$/.test(host);

// 从链接或手机分享文字里找出淘宝链接，没有则返回 null
export function findTaobaoLink(text) {
  const match = text.match(/https?:\/\/[^\s"'<>，。「」]+/i)?.[0] ?? text.match(/^[\w.-]+\.(?:taobao|tmall)\.com\S*$/i)?.[0];
  if (!match) return null;
  try {
    const url = new URL(/^https?:/i.test(match) ? match : `https://${match}`);
    url.protocol = 'https:';
    return isTaobaoHost(url.hostname) || /(^|\.)tb\.cn$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

// 商品页有店名和头像；店铺首页只有店名，没有头像
function readShopName() {
  const firstLine = (el) => el?.innerText?.trim().split('\n')[0].trim() ?? '';
  const fromItem = firstLine(document.querySelector('[class*="shopName--"]'));
  const fromShop = firstLine(document.querySelector('.slogo-shopname')) || document.title.match(/^首页-(.+)-(?:天猫|淘宝)[^-]*$/)?.[1].trim() || '';
  const icon = document.querySelector('img[class*="shopIconImg--"]')?.src ?? '';
  return {
    name: fromItem || fromShop,
    avatar: fromItem && /^https?:/.test(icon) ? icon.replace(/^http:/, 'https:') : '',
    isItem: Boolean(fromItem),
    title: document.title,
  };
}
async function readShopFrom(page, link) {
  await page.goto(link, { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 10; i++) {
    await sleep(1000);
    const reason = blockedReason(page);
    if (reason) return { reason };
    const { hostname } = new URL(page.url());
    if (/(^|\.)tb\.cn$/.test(hostname)) continue;
    if (!isTaobaoHost(hostname)) return { reason: '链接跳转到了淘宝以外的网站' };
    // 淘宝链接可能中途跳转到天猫，读取被打断时下一轮再读
    const found = await page.evaluate(readShopName).catch((error) => {
      if (/context was destroyed|navigation/i.test(error.message)) return {};
      throw error;
    });
    // 商品页的头像可能比店名晚出现，多等几秒
    if (found.name && (found.avatar || !found.isItem || i >= 5)) return found;
  }
  return { reason: '没有读到店名，请直接输入完整店名' };
}

export function createTaobao(profileDir) {
  let contextPromise = null;

  async function getPage() {
    contextPromise ??= chromium
      .launchPersistentContext(profileDir, { channel: 'chrome', headless: false, viewport: null })
      .then((context) => {
        context.once('close', () => { contextPromise = null; });
        return context;
      })
      .catch((error) => {
        contextPromise = null;
        throw error;
      });
    const context = await contextPromise;
    return context.pages()[0] ?? context.newPage();
  }

  return {
    // 打开个人页面，未登录时由淘宝自己转到登录确认页
    async checkLogin() {
      const page = await getPage();
      await page.goto(FOLLOWED_URL, { waitUntil: 'domcontentloaded' });
      await sleep(6000);
      const reason = blockedReason(page);
      if (reason) await page.bringToFront();
      return { reason };
    },
    async search(keyword, shop) {
      const page = await getPage();
      const q = encodeURIComponent(`${keyword} ${shop}`);
      await page.goto(`https://s.taobao.com/search?page=1&q=${q}`, { waitUntil: 'domcontentloaded' });
      const names = page.locator('[class*="shopNameText--"]');
      for (let i = 0; i < 40; i++) {
        const reason = blockedReason(page);
        if (reason) return { reason };
        if ((await names.count()) > 0) {
          await sleep(2000);
          const late = blockedReason(page);
          return late ? { reason: late } : page.evaluate(readCards);
        }
        await sleep(500);
      }
      return { reason: '20 秒内没有出现商品' };
    },

    // 每次滑到底等 3 秒，连续两次没有新店铺才算读完；100 次是防止页面异常时停不下来
    async importFollowed(onProgress = () => {}) {
      const page = await getPage();
      await page.goto(FOLLOWED_URL, { waitUntil: 'domcontentloaded' });
      await sleep(6000);
      const shops = new Map();
      let idle = 0;
      for (let i = 0; i < 100 && idle < 2; i++) {
        const reason = blockedReason(page);
        if (reason) return { reason, shops: [...shops.values()] };
        const before = shops.size;
        for (const s of await page.evaluate(readFollowed)) if (!shops.get(s.name)?.avatar) shops.set(s.name, s);
        idle = shops.size > before ? 0 : idle + 1;
        onProgress(shops.size);
        if (idle < 2) {
          await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' }));
          await sleep(3000);
        }
      }
      const list = [...shops.values()];
      if (list.length === 0) return { reason: '没有读到关注的店铺', shops: list };
      return { shops: list, complete: idle >= 2 };
    },

    // 打开店铺或商品链接，读出店名；只有商品页能读到头像
    async resolveShop(link) {
      return readShopFrom(await getPage(), link);
    },
    async close() {
      if (contextPromise) await (await contextPromise).close();
    },
  };
}
