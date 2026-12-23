// tools/_cdp-offline-banner.mjs — 验证离线横幅：setOfflineMode(true) 后出现，恢复后消失
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9253;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-off-'));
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
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR ' + JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 160)); };
await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Network.enable');
await cmd('Page.navigate', { url: BASE });
for (let i = 0; i < 40; i++) { if (await ev(`document.body.innerText.includes('Type de véhicule')`) === true) break; await sleep(1500); }
await sleep(1500);
const has = async () => await ev(`document.body.innerText.includes('Mode hors-ligne')`);
console.log('online   : banner =', await has(), '(attendu False)');
console.log('bridge   :', await ev(`JSON.stringify({ watch: typeof window.__cdrWatchNet, dbg: typeof window.__cdrNetDebug, online: navigator.onLine })`));
await cmd('Network.setOfflineMode', { value: true });
await sleep(2000);
console.log('net state:', await ev(`navigator.onLine`), '| fire debug:', await ev(`(window.__cdrNetDebug && window.__cdrNetDebug(), 'ok')`));
await sleep(1500);
console.log('offline  : banner =', await has(), '(attendu True)  role=alert:', await ev(`!!document.querySelector('[role=alert]')`));
// CDP headless 下 setOfflineMode 不翻转 navigator.onLine —— 直接注入离线状态
await ev(`(window.__cdrNetForce ? (window.__cdrNetForce(false), 'forced offline') : 'NO __cdrNetForce')`);
await sleep(1500);
console.log('forced   : banner =', await has(), '(attendu True)  role=alert:', await ev(`!!document.querySelector('[role=alert]')`), '| bg:', await ev(`(document.querySelector('[role=alert]') ? getComputedStyle(document.querySelector('[role=alert]')).backgroundColor : 'n/a')`));
await ev(`(window.__cdrNetForce && window.__cdrNetForce(true), 'ok')`);
await sleep(1200);
console.log('unforced : banner =', await has(), '(attendu False)');
await cmd('Network.setOfflineMode', { value: false });
await sleep(2500);
console.log('back     : banner =', await has(), '(attendu False)');
console.log('exceptions:', errs.length, errs.slice(0, 3));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
