// tools/_cdp-h1-check.mjs — 验证每个路由渲染 <h1> 且 FocusOnNavigate 把焦点落在 h1 上
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9247;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-h1-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--ignore-certificate-errors',
    `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const cmd = (method, params = {}, to = 40000) => new Promise(res => { const mid = ++id; const tm = setTimeout(() => { pend.delete(mid); res({ timeout: true }); }, to); pend.set(mid, m => { clearTimeout(tm); res(m); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR'); };
await cmd('Runtime.enable'); await cmd('Page.enable');

const routes = [['', 'Type de véhicule'], ['quiz?count=5&vehicle=auto', 'Question'], ['study', 'Mode Étude'], ['termes', 'Exercices par termes'], ['statistics', 'Mes Statistiques'], ['page-inexistante', 'Page introuvable']];
let fails = 0;
for (const [route, marker] of routes) {
    await cmd('Page.navigate', { url: BASE + route });
    let ok = false;
    for (let i = 0; i < 40 && !ok; i++) { ok = (await ev(`document.body.innerText.includes(${JSON.stringify(marker)})`)) === true; if (!ok) await sleep(1200); }
    await sleep(1200);
    const h1 = await ev(`(()=>{const h=document.querySelector('h1');return h?((document.activeElement===h?'focused ':'unfocused ')+h.textContent.trim().substring(0,40)):'NO H1'})()`);
    console.log(`${route.padEnd(28)} h1: ${h1}`);
    if (!String(h1).includes('focused')) fails++;
}
console.log(fails ? `FAILS: ${fails}` : 'ALL ROUTES: h1 present + focused');
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(fails ? 1 : 0);
