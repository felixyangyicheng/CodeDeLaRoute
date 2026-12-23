// tools/_cdp-warm-check.mjs — 验证 three.js 空闲预热：无 3D 的页面停留后模块应已被抓取
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9243;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-warm-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--ignore-certificate-errors',
    `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const cmd = (method, params = {}, t = 40000) => new Promise(res => {
    const mid = ++id; const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
    pending.set(mid, m => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: mid, method, params }));
});
const ev = async (expr, t = 5000) => {
    const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }, t);
    return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 150));
};
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Page.navigate', { url: BASE + 'statistics' });
for (let i = 0; i < 40; i++) { if (await ev(`document.body.innerText.includes('Mes Statistiques')`) === true) break; await sleep(1500); }
console.log('t=0   three fetched?', await ev(`performance.getEntriesByType('resource').some(e=>e.name.includes('three-scenes'))`));
await sleep(9000);   // 空闲窗口
console.log('t=9s  three fetched?', await ev(`performance.getEntriesByType('resource').some(e=>e.name.includes('three-scenes'))`));
console.log('module count:', await ev(`performance.getEntriesByType('resource').filter(e=>e.name.includes('three')).map(e=>e.name.split('/').pop().slice(0,30)).join(',')`));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
