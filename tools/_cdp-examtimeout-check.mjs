// tools/_cdp-examtimeout-check.mjs — P2 验证：考试每题 20s 超时自动提交并前进（组件化后行为不变）
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9256;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-eto-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--ignore-certificate-errors',
    `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pend = new Map(); const errs = [];
ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 120));
};
const cmd = (method, params = {}, to = 40000) => new Promise(res => { const mid = ++id; const tm = setTimeout(() => { pend.delete(mid); res({ timeout: true }); }, to); pend.set(mid, m => { clearTimeout(tm); res(m); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR ' + JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 160)); };
const qnum = async () => await ev(`(document.body.innerText.match(/Question (\\d+)/)||[])[1] || '?'`);
await cmd('Runtime.enable'); await cmd('Page.enable');

await cmd('Page.navigate', { url: BASE + 'quiz?exam=true&vehicle=auto' });
for (let i = 0; i < 40; i++) { if (String(await qnum()) === '1') break; await sleep(1500); }
console.log('exam q1 loaded. countdown chip visible:', await ev(`document.body.innerText.includes('s') && !!document.querySelector('[class*=mud-chip]')`));
console.log('per-question bar present:', await ev(`[...document.querySelectorAll('.mud-progress-linear')].length >= 2`));
await sleep(24000);   // 20s 超时 + 1.5s 自动前进
const n1 = await qnum();
console.log('after 24s (no click): question =', n1, '(attendu 2 — 超时自动提交并前进)');
// 全局倒计时读数合理性（30min 内递减）
console.log('global chip sample:', await ev(`(document.body.innerText.match(/\\d\\d:\\d\\d/)||['?'])[0]`));
await sleep(4000);
console.log('q2 loaded:', await qnum());
console.log('exceptions:', errs.length, errs.slice(0, 3));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(n1 === '2' ? 0 : 1);
