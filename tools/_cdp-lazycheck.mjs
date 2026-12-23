// tools/_cdp-lazycheck.mjs — 验证 QuickGrid 按需加载：home 不下载；/statistics 冷启动按需下载并渲染分页器
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9244;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-lazy-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--ignore-certificate-errors',
    `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const errs = [];
ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 150));
};
const cmd = (method, params = {}, t = 40000) => new Promise(res => {
    const mid = ++id; const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
    pending.set(mid, m => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: mid, method, params }));
});
const ev = async (expr, t = 5000) => {
    const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }, t);
    return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR:' + JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 140));
};
const hasQG = async () => await ev(`JSON.stringify(performance.getEntriesByType('resource').filter(e=>e.name.includes('QuickGrid')).map(e=>e.name.split('/').pop().slice(0,50)))`);
await cmd('Runtime.enable'); await cmd('Page.enable');

// A. home：不应请求 QuickGrid wasm
await cmd('Page.navigate', { url: BASE });
for (let i = 0; i < 40; i++) { if (await ev(`document.body.innerText.includes('Type de véhicule')`) === true) break; await sleep(1500); }
await sleep(3000);
console.log('A) home QuickGrid requests:', await hasQG());

// B. 冷启动 /statistics：应按需加载并渲染
await cmd('Page.navigate', { url: BASE + 'statistics' });
let ok = false;
for (let i = 0; i < 40 && !ok; i++) { ok = (await ev(`document.body.innerText.includes('Mes Statistiques')`) === true); if (!ok) await sleep(1500); }
await sleep(2500);
console.log('B) statistics rendered:', ok, '| QuickGrid requests:', await hasQG());
console.log('   blazor-error-ui visible:', await ev(`(()=>{const e=document.querySelector('#blazor-error-ui');return e?getComputedStyle(e).display!=='none':'no el'})()`));
console.log('exceptions:', errs.length, errs.slice(0, 3));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
