// tools/_cdp-quick-probe.mjs — 一次性冒烟探针：打开 URL，报告标题/正文片段/控制台错误
// 用法: node tools/_cdp-quick-probe.mjs <url> [等待ms] [端口]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const url = process.argv[2];
const WAIT = Number(process.argv[3] || 20000);
const PORT = Number(process.argv[4] || 9235);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-probe-'));
const args = ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
    '--ignore-certificate-errors', `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'];
const edge = spawn(EDGE, args, { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const errs = [];
ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push('EX: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '').split('\n')[0]);
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errs.push('LOG: ' + m.params.entry.text.slice(0, 160));
};
const cmd = (method, params = {}, t = 15000) => new Promise(res => {
    const mid = ++id; const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
    pending.set(mid, m => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: mid, method, params }));
});
const ev = async (expr, t = 8000) => {
    const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }, t);
    return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? JSON.stringify(r.result?.exceptionDetails || r).slice(0, 200));
};
await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Log.enable');
console.log('goto', url);
await cmd('Page.navigate', { url }, 30000);
await sleep(WAIT);
console.log('title:', await ev('document.title'));
console.log('urlNow:', await ev('location.href'));
console.log('bodyLen:', await ev('document.body.innerText.length'));
console.log('body(600):', String(await ev('document.body.innerText.slice(0,600)')).replace(/\n/g, ' ⏎ '));
const perf = await ev(`JSON.stringify(performance.getEntriesByType('navigation')[0]?{ttfb:Math.round(performance.getEntriesByType('navigation')[0].responseStart),dcl:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd)}:null)`);
console.log('perf:', perf);
console.log('errors:'); errs.slice(0, 15).forEach(e => console.log('  ' + e));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
