// tools/_cdp-dom-check.mjs — 检查 /statistics 的 QuickGrid 行数与分页器状态
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9239;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-dom-'));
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
const ev = async (expr, t = 4000) => {
    const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }, t);
    return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 150));
};
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{try{if(!localStorage.getItem('cdlr_history')){const h=[];for(let i=0;i<100;i++){h.push({Date:new Date(Date.now()-i*3600000).toISOString(),Category:'C'+(i%7),TotalQuestions:40,CorrectAnswers:20+(i%20),Score:50+(i%40),Duration:'00:'+String(10+i%50).padStart(2,'0')+':00'})}localStorage.setItem('cdlr_history',JSON.stringify(h));}}catch(e){}})();` });
await cmd('Page.navigate', { url: BASE + 'statistics' });
for (let i = 0; i < 50; i++) { if (await ev(`document.body.innerText.includes('Mes Statistiques')`) === true) break; await sleep(1500); }
await sleep(2500);
console.log('rows in tbody:', await ev(`document.querySelectorAll('table.quickgrid-table tbody tr, .quickgrid-table tbody tr').length`));
console.log('chips:', await ev(`document.querySelectorAll('.cdr-chip-static').length`));
console.log('paginator text:', await ev(`(document.querySelector('.paginator')?.innerText||document.querySelector('nav')?.innerText||'(none)').slice(0,120)`));
console.log('all buttons:', await ev(`[...document.querySelectorAll('button')].map(b=>b.innerText.trim()).filter(t=>t).slice(-14).join('|')`));
console.log('grid count label:', await ev(`document.body.innerText.match(/of \\d+|\\d+ items?/i)?.[0] || 'n/a'`));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
