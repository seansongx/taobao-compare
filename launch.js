// 在后台启动 server.js，不留终端窗口。启动成功后本进程退出，失败时显示日志
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = import.meta.dirname;
const LOG = path.join(ROOT, 'server.log');

const log = fs.openSync(LOG, 'a');
const logStart = fs.fstatSync(log).size;
// 已经在运行时，新进程只会打开页面然后退出
const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
  cwd: ROOT,
  detached: true,
  windowsHide: true,
  stdio: ['ignore', log, log],
});
child.unref();

let ok = false;
for (let i = 0; i < 40 && !ok; i++) {
  await sleep(250);
  ok = await fetch('http://127.0.0.1:5178/api/state').then((r) => r.ok, () => false);
  if (!ok && child.exitCode) break;
}
if (!ok) {
  console.error('启动失败：');
  console.error(fs.readFileSync(LOG).subarray(logStart).toString('utf8').trim() || '没有错误信息，请重试');
}
process.exit(ok ? 0 : 1);
