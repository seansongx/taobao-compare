// 用法：node server.js，只监听本机，浏览器打开 http://127.0.0.1:5178
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readResults, renderPage } from './build-page.js';
import { collectShop, writeJson } from './collect.js';
import { createTaobao, findTaobaoLink } from './taobao.js';

const ROOT = import.meta.dirname;
const MAX_SHOPS = 10;

class UserError extends Error {}

export async function createApp({ taobao, dataDir, delayMs = 3000, onQuit = () => {} }) {
  const resultsDir = path.join(dataDir, 'results');
  const shopsFile = path.join(dataDir, 'shops.json');
  const job = { running: false, type: '', message: '', log: [], blocked: false, keyword: '', suggest: null, suggestAvatar: '', resultUrl: '' };
  let abort = null;

  // shop: { name, source, confirmed, info, candidates, lastCollected: { 关键词: 时间 } }
  let shops;
  try {
    shops = JSON.parse(await fs.readFile(shopsFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    shops = [];
    for (const r of await readResults(resultsDir)) {
      let shop = shops.find((s) => s.name === r.shop);
      if (!shop) shops.push((shop = { name: r.shop, source: '手动', confirmed: true, lastCollected: {} }));
      if (!(shop.lastCollected[r.keyword] > r.time)) shop.lastCollected[r.keyword] = r.time;
    }
    await saveShops();
  }

  async function saveShops() {
    await writeJson(shopsFile, shops);
  }

  function start(type, message, run) {
    if (job.running) throw new UserError('有任务正在进行，请等它结束');
    abort = new AbortController();
    Object.assign(job, { running: true, type, message, log: [], blocked: false, suggest: null, suggestAvatar: '', resultUrl: '' });
    run(abort.signal)
      .catch((error) => { job.message = abort.signal.aborted ? '已停止' : `出错：${error.message.split('\n')[0]}`; })
      // 做完就关窗口；停在登录或验证页时留着，等用户处理
      .then(() => (job.blocked ? null : taobao.close()))
      .catch((error) => console.error('关闭采集窗口失败：', error.message))
      .finally(() => { job.running = false; });
  }

  function block(reason) {
    job.blocked = /登录|验证/.test(reason);
    job.message = job.blocked ? `已停止：淘宝${reason}。请到采集窗口完成：有「快速进入」就点一下，没有就正常登录或验证。不要关窗口，然后重试` : `已停止：${reason}`;
  }

  const actions = {
    async add({ name }) {
      const clean = String(name ?? '').trim();
      const link = findTaobaoLink(clean);
      if (link) {
        start('link', '正在打开链接读取店名', async () => {
          const r = await taobao.resolveShop(link);
          if (r.reason) return block(r.reason);
          job.log.push(`页面标题：${r.title}`);
          const known = shops.find((s) => s.name === r.name);
          if (known) {
            if (r.avatar) {
              known.avatar = r.avatar;
              await saveShops();
            }
            job.message = `${r.name} 已经在列表里${r.avatar ? '，头像已更新' : ''}`;
          } else {
            Object.assign(job, { message: `读到店名：${r.name}`, suggest: r.name, suggestAvatar: r.avatar });
          }
          if (!r.avatar && !known?.avatar) job.log.push('店铺首页没有头像，第一次采集这家店时会自动补上');
        });
        return;
      }
      if (/https?:\/\//i.test(clean)) throw new UserError('只支持淘宝和天猫的链接');
      if (!clean || clean.length > 60) throw new UserError('请输入完整店名，或粘贴店铺链接');
      if (shops.some((s) => s.name === clean)) throw new UserError('这家店已经在列表里');
      const suggested = job.suggest === clean;
      const avatar = suggested ? job.suggestAvatar : '';
      if (suggested) Object.assign(job, { suggest: null, suggestAvatar: '', message: `已添加：${clean}` });
      shops.push({ name: clean, source: '手动', avatar, confirmed: false, lastCollected: {} });
      await saveShops();
    },

    async remove({ name }) {
      shops = shops.filter((s) => s.name !== name);
      await saveShops();
    },

    async rename({ name, to }) {
      const shop = shops.find((s) => s.name === name);
      if (!shop?.candidates?.some((c) => c.name === to)) throw new UserError('没有这个候选店名');
      if (shops.some((s) => s.name === to)) shops = shops.filter((s) => s !== shop);
      else Object.assign(shop, { name: to, confirmed: false, candidates: undefined });
      await saveShops();
    },

    async collect({ keyword, names }) {
      const word = String(keyword ?? '').trim();
      if (!word || word.length > 40) throw new UserError('请输入要找的商品，比如 牛仔裤、笔记本电脑');
      const queue = shops.filter((s) => Array.isArray(names) && names.includes(s.name));
      if (queue.length === 0) throw new UserError('请至少选一家店');
      if (queue.length > MAX_SHOPS) throw new UserError(`一次最多选 ${MAX_SHOPS} 家`);
      job.keyword = word;
      start('collect', '准备开始', async (signal) => {
        const query = new URLSearchParams({ keyword: word });
        for (const [i, shop] of queue.entries()) {
          if (i > 0) {
            job.message = `等待 ${Math.round(delayMs / 1000)} 秒后采集：${shop.name}（${i + 1}/${queue.length}）`;
            await sleep(delayMs, undefined, { signal });
          }
          job.message = `正在采集：${shop.name}（${i + 1}/${queue.length}）`;
          const r = await collectShop(taobao, word, shop.name, resultsDir);
          if (r.reason) return block(r.reason);
          if (r.matched.length > 0) {
            Object.assign(shop, { confirmed: true, candidates: undefined });
            shop.lastCollected[word] = new Date().toISOString();
            query.append('shop', shop.name);
            job.resultUrl = `/compare?${query}`;
            job.log.push(`${shop.name}：${r.matched.length} 款${r.noLink ? `，另有 ${r.noLink} 款没读到链接` : ''}`);
          } else {
            shop.candidates = r.found.filter(([n]) => n).slice(0, 5).map(([n, count]) => ({ name: n, count }));
            job.log.push(`${shop.name}：没有店名完全一致的商品`);
          }
          await saveShops();
          signal.throwIfAborted();
          // 还没有头像的店，借一个商品页补上，每家只需一次
          const item = shop.avatar ? null : r.matched.find((c) => c.id);
          if (item) {
            job.message = `正在补头像：${shop.name}（${i + 1}/${queue.length}）`;
            await sleep(delayMs, undefined, { signal });
            const found = await taobao.resolveShop(item.url);
            if (/登录|验证/.test(found.reason ?? '')) return block(found.reason);
            if (found.name === shop.name && found.avatar) {
              shop.avatar = found.avatar;
              await saveShops();
            }
            signal.throwIfAborted();
          }
        }
        job.message = '采集完成';
      });
    },

    async import() {
      start('import', '正在读取关注的店铺', async () => {
        const { reason, shops: followed, complete } = await taobao.importFollowed((n) => { job.message = `正在读取关注的店铺，已读到 ${n} 家`; });
        const fresh = (followed ?? []).filter((f) => !shops.some((s) => s.name === f.name));
        for (const f of followed ?? []) {
          const known = shops.find((s) => s.name === f.name);
          if (known) Object.assign(known, { info: f.info, avatar: f.avatar || known.avatar });
          else shops.push({ name: f.name, source: '关注', info: f.info, avatar: f.avatar, confirmed: false, lastCollected: {} });
        }
        await saveShops();
        if (reason) block(reason);
        else job.message = `读到 ${followed.length} 家关注的店铺，新增 ${fresh.length} 家${complete === false ? '，可能还没读完' : ''}`;
      });
    },

    async login() {
      start('login', '正在检查登录状态', async () => {
        const { reason } = await taobao.checkLogin();
        if (reason) block(reason);
        else job.message = '已登录，可以开始采集';
      });
    },
    async quit() {
      if (job.running) throw new UserError('有任务正在进行，请等它结束或先停止');
      setTimeout(onQuit, 200);
    },

    async stop() {
      if (job.running && job.type === 'collect') {
        job.message = '正在停止';
        abort.abort();
      }
    },
  };

  async function readBody(req) {
    let text = '';
    for await (const chunk of req.setEncoding('utf8')) {
      text += chunk;
      if (text.length > 100_000) throw new UserError('请求过大');
    }
    return JSON.parse(text || '{}');
  }

  return http.createServer(async (req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
      res.end(body);
    };
    const json = (status, value) => send(status, 'application/json', JSON.stringify(value));
    try {
      // 只接受本机页面的请求，防止其他网站借浏览器操作这个服务
      const host = `127.0.0.1:${req.socket.localPort}`;
      if (req.headers.host !== host) return json(403, { error: '只能通过 127.0.0.1 访问' });
      const url = new URL(req.url, `http://${host}`);

      if (req.method === 'GET' && url.pathname === '/') {
        return send(200, 'text/html', await fs.readFile(path.join(ROOT, 'app.html'), 'utf8'));
      }
      if (req.method === 'GET' && url.pathname === '/compare') {
        const { html } = await renderPage(url.searchParams.get('keyword') ?? '', dataDir, shops);
        return send(200, 'text/html', html);
      }
      if (req.method === 'GET' && url.pathname === '/api/state') {
        const keywords = [...new Set((await readResults(resultsDir)).map((r) => r.keyword))];
        return json(200, { shops, job, keywords, maxShops: MAX_SHOPS, delayMs });
      }
      const name = url.pathname.match(/^\/api\/(\w+)$/)?.[1];
      if (req.method === 'POST' && name && Object.hasOwn(actions, name)) {
        if (req.headers.origin !== `http://${host}`) return json(403, { error: '来源不允许' });
        await actions[name](await readBody(req));
        return json(200, { ok: true });
      }
      json(404, { error: '没有这个页面' });
    } catch (error) {
      if (!(error instanceof UserError)) console.error(error);
      json(error instanceof UserError ? 400 : 500, { error: error.message });
    }
  });
}

if (import.meta.main) {
  const port = 5178;
  const taobao = createTaobao(path.join(ROOT, '.browser-profile'));
  const quit = async () => {
    await taobao.close().catch(() => {});
    process.exit();
  };
  const server = await createApp({ taobao, dataDir: ROOT, onQuit: quit });
  const address = `http://127.0.0.1:${port}/`;
  const openPage = () => spawn('explorer.exe', [address], { stdio: 'ignore', detached: true }).unref();
  server.on('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    console.log(`已经在运行：${address}`);
    openPage();
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`已启动：${address}`);
    openPage();
  });
  process.once('SIGINT', quit);
}
