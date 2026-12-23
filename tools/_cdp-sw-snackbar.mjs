// tools/_cdp-sw-snackbar.mjs — 验证 SW 更新提示：__cdrSwDebug 触发后 snackbar 出现，点击执行 reload
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9254;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-swb-'));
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
const cmd = (method, params = {}, to = 15000) => new Promise(res => { const mid = ++id; const tm = setTimeout(() => { pend.delete(mid); res({ timeout: true }); }, to); pend.set(mid, m => { clearTimeout(tm); res(m); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR ' + JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 160)); };
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Page.navigate', { url: BASE });
for (let i = 0; i < 40; i++) { if (await ev(`document.body.innerText.includes('Type de véhicule')`) === true) break; await sleep(1500); }
await sleep(2500);   // SW 首次安装+claim 完成（此时 base controller 为 null → 不该弹提示）
console.log('sw notify fn:', await ev(`typeof window.__cdrSwNotify`), '| snackbar auto (attendu none):', await ev(`!!document.querySelector('.mud-snackbar')`));
console.log('debug fire:', await ev(`(window.__cdrSwDebug ? (window.__cdrSwDebug(), 'fired') : 'NO __cdrSwDebug')`));
await sleep(1500);
console.log('snackbar shown:', await ev(`!!document.querySelector('.mud-snackbar')`), '| text:', await ev(`(document.querySelector('.mud-snackbar')?.innerText || '').substring(0, 80)`));
console.log('exceptions:', errs.length, errs.slice(0, 3));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
