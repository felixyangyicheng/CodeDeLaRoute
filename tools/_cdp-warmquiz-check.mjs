// tools/_cdp-warmquiz-check.mjs — P1 验证：首页空闲预热后，第一次进 Quiz 的耗时
// 用法: node tools/_cdp-warmquiz-check.mjs [baseUrl] [预热等待秒数]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const WARM = Number(process.argv[3] ?? 20) * 1000;
const PORT = 9255;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-wq-'));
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
await cmd('Runtime.enable'); await cmd('Page.enable');

await cmd('Page.navigate', { url: BASE });
for (let i = 0; i < 40; i++) { if (await ev(`document.body.innerText.includes('Type de véhicule')`) === true) break; await sleep(1500); }
console.log(`home ready; 预热等待 ${WARM / 1000}s（协作式展开应在其间完成）…`);
await sleep(WARM);
// 预热是否完成：点 Terms 不应触发大展开？直接测 quiz 跳转耗时
await ev(`window.__t0=performance.now();'ok'`);
await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'').startsWith('quiz?count=10&vehicle=auto'));if(a)a.click();})()`);
let appeared = -1, blocked = 0;
const t0 = Date.now();
while (Date.now() - t0 < 40000) {
    const r = await ev(`document.body.innerText.includes('Question 1')?(performance.now()-window.__t0):-1`, 2500);
    if (r === 'BLOCKED') { blocked++; continue; }
    if (typeof r === 'number' && r >= 0) { appeared = Math.round(r); break; }
    await sleep(300);
}
console.log(`first quiz start (after home warm): ${appeared}ms blocked=${blocked}  (未预热时该跳转为秒级到数十秒)`);
await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'')==='termes');if(a)a.click();})()`);
let ok2 = false; const t1 = Date.now();
while (Date.now() - t1 < 20000 && !ok2) { ok2 = (await ev(`document.body.innerText.includes('Exercices par termes')`)) === true; if (!ok2) await sleep(300); }
console.log(`then termes ready: ${ok2}`);
console.log('exceptions:', errs.length, errs.slice(0, 2));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
