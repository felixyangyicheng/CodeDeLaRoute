// tools/_probe-timing.mjs — 测量各页面 SPA 切换的真实渲染耗时
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'https://felixyangyicheng.github.io/CodeDeLaRoute/';
const PORT = 9231;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-timing-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const cmd = (method, params = {}, to = 5000) => new Promise(res => { const mid = ++id; const timer = setTimeout(() => { pend.delete(mid); res({ timeout: true }); }, to); pend.set(mid, m => { clearTimeout(timer); res(m); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); return r.timeout ? 'BLOCKED' : r.result?.result?.value; };
await cmd('Runtime.enable'); await cmd('Page.enable');

async function timeTransition(name, href, marker, budget = 45000) {
    await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'')===${JSON.stringify(href)});if(a)a.click();})()`);
    const t0 = Date.now();
    while (Date.now() - t0 < budget) {
        const r = await ev(`document.body.innerText.includes(${JSON.stringify(marker)})`);
        if (r === true) { console.log(`${name.padEnd(28)} ${((Date.now() - t0) / 1000).toFixed(1)}s`); return; }
        if (r === 'BLOCKED') console.log(`   (${((Date.now() - t0) / 1000).toFixed(0)}s blocked...)`);
        await sleep(500);
    }
    console.log(`${name.padEnd(28)} >${budget / 1000}s STILL NOT READY`);
}

for (let round = 0; round < 2; round++) {
    console.log(`--- round ${round + 1} (cold/warm) ---`);
    await cmd('Page.navigate', { url: BASE }, 8000);
    for (let i = 0; i < 70; i++) { if (await ev(`document.body.innerText.includes('Type de véhicule')`) === true) break; await sleep(500); }
    await timeTransition('→ study', 'study', 'Mode Étude');
    await timeTransition('→ statistics', 'statistics', 'Mes Statistiques');
    await timeTransition('→ termes', 'termes', 'Exercices par termes');
    await timeTransition('→ quiz vitesse', 'quiz?count=10&category=Vitesse&vehicle=auto', 'Question');
    await timeTransition('→ home', '', 'Type de véhicule');
}
ws.close(); edge.kill('SIGKILL');
try { await import('node:fs').then(fs => fs.rmSync(prof, { recursive: true, force: true })); } catch {}
process.exit(0);
