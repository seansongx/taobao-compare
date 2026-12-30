// 命令行入口，操作的是同一个本地服务，服务没开会自动启动。用法见 node cli.js help
import { spawn } from 'node:child_process';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { getProducts } from './build-page.js';

const ROOT = import.meta.dirname;
const BASE = 'http://127.0.0.1:5178';
const HELP = `node cli.js shops [文字]              列出店铺，可按文字查找
node cli.js login                     检查登录
node cli.js import                    导入关注的店铺
node cli.js add <完整店名或链接>      添加店铺；链接会先读出店名，确认后再用店名添加
node cli.js collect <关键词> <店名>...  采集，最多 10 家
node cli.js list <关键词> [选项]      筛选已采集的结果，不访问淘宝
  --shop 店名  --gender 男款|女款|童装  --fit 直筒（可重复，需同时满足）
  --text 文字  --min 价格  --max 价格  --sort price|sales  --limit 数量`;

async function getState() {
  const res = await fetch(`${BASE}/api/state`);
  if (!res.ok) throw new Error(`本地服务出错：${(await res.json()).error}`);
  return res.json();
}

async function ensureServer() {
  try {
    return await getState();
  } catch (error) {
    if (error.cause?.code !== 'ECONNREFUSED') throw error;
  }
  spawn('explorer.exe', [path.join(ROOT, 'start.cmd')], { stdio: 'ignore', detached: true }).unref();
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    const state = await getState().catch(() => null);
    if (state) return state;
  }
  throw new Error('本地服务没有启动成功，请手动双击 start.cmd');
}

// 执行操作并等它结束；被登录或验证拦住时退出码为 2
async function run(action, body = {}) {
  await ensureServer();
  const res = await fetch(`${BASE}/api/${action}`, { method: 'POST', headers: { origin: BASE }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json()).error);
  let state;
  let last = '';
  do {
    state = await getState();
    if (state.job.message !== last) console.log((last = state.job.message));
    if (state.job.running) await sleep(500);
  } while (state.job.running);
  for (const line of state.job.log) console.log(`  ${line}`);
  if (state.job.blocked) process.exitCode = 2;
  return state;
}

const commands = {
  async shops([text = '']) {
    const { shops } = await ensureServer();
    const found = shops.filter((s) => s.name.toLowerCase().includes(text.toLowerCase()));
    for (const s of found) {
      const collected = Object.keys(s.lastCollected).join('、');
      console.log([s.name, s.confirmed ? '已确认' : '待确认', collected && `采集过：${collected}`].filter(Boolean).join(' | '));
      if (s.candidates) console.log(`  店名对不上，搜到：${s.candidates.map((c) => `${c.name} x${c.count}`).join('；')}`);
    }
    console.log(`共 ${found.length} 家`);
  },

  login: () => run('login'),
  import: () => run('import'),

  async add([name]) {
    if (!name) throw new Error('请提供完整店名或链接');
    const before = await ensureServer();
    const { shops, job } = await run('add', { name });
    if (job.suggest && job.suggest !== before.job.suggest) console.log(`请确认店名，正确的话再执行：add "${job.suggest}"`);
    else if (shops.some((s) => s.name === name.trim())) console.log(`列表里已有：${name.trim()}`);
  },

  async collect([keyword, ...names]) {
    if (!keyword || names.length === 0) throw new Error('请提供关键词和至少一个完整店名');
    const { shops } = await ensureServer();
    const unknown = names.filter((n) => !shops.some((s) => s.name === n));
    if (unknown.length) throw new Error(`店铺不在列表里，先用 add 添加：${unknown.join('、')}`);
    const { job } = await run('collect', { keyword, names });
    if (job.resultUrl) console.log(`采集结果：${BASE}${job.resultUrl}`);
  },

  async list([keyword], o) {
    if (!keyword) throw new Error('请提供关键词');
    const number = (v, name) => {
      if (v !== undefined && !Number.isFinite(Number(v))) throw new Error(`--${name} 要填数字`);
      return v === undefined ? undefined : Number(v);
    };
    const min = number(o.min, 'min') ?? -Infinity;
    const max = number(o.max, 'max') ?? Infinity;
    const limit = number(o.limit, 'limit') ?? 20;
    const all = await getProducts(keyword, path.join(ROOT, 'results'));
    const found = all.filter((p) => (!o.shop || p.shop === o.shop)
      && (!o.gender || p.gender === o.gender || (o.gender !== '童装' && ['男女同款', '未标明'].includes(p.gender)))
      && (o.fit ?? []).every((f) => p.fits.includes(f))
      && (!o.text || p.title.toLowerCase().includes(o.text.toLowerCase()))
      && (p.price ?? Infinity) >= min && (p.price ?? Infinity) <= max);
    if (o.sort === 'price') found.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    if (o.sort === 'sales') found.sort((a, b) => b.sales - a.sales);
    for (const p of found.slice(0, limit)) {
      console.log([`¥${p.price}${p.priceNotes.length ? `（${p.priceNotes.join('，')}）` : ''}`, p.shop, p.fits.join('·'), p.salesText, p.title, p.url].filter(Boolean).join(' | '));
    }
    const times = all.map((p) => p.time).sort();
    console.log(`符合 ${found.length} 款，显示 ${Math.min(found.length, limit)} 款；共采集 ${all.length} 款${times.length ? `，最早采集于 ${new Date(times[0]).toLocaleString('zh-CN')}` : ''}`);
  },

  help: async () => console.log(HELP),
};

try {
  const { values, positionals: [command = 'help', ...args] } = parseArgs({
    allowPositionals: true,
    options: {
      shop: { type: 'string' }, gender: { type: 'string' }, fit: { type: 'string', multiple: true }, text: { type: 'string' },
      min: { type: 'string' }, max: { type: 'string' }, sort: { type: 'string' }, limit: { type: 'string' },
    },
  });
  if (!Object.hasOwn(commands, command)) throw new Error(`没有这个命令：${command}\n${HELP}`);
  await commands[command](args, values);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
