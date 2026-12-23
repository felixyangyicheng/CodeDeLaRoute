// tools/_cdp-stats-paging.mjs — 验证 /statistics 翻页 + 表头排序可用
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9240;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-page-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--ignore-certificate-errors',
    `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); let exErr = 0;
ws.onmessage = e => { const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') { exErr++; console.log('EX:', (m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 140)); } };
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
for (let i = 0; i < 50; i++) { if (await ev(`document.body.innerText.includes('Page 1 of 10')`) === true) break; await sleep(1500); }
console.log('page1 label:', await ev(`document.querySelector('.paginator')?.innerText?.replace(/\\s+/g,' ').slice(0,60)`));
const first1 = await ev(`[...document.querySelectorAll('.quickgrid-table tbody tr')].slice(0,3).map(r=>r.innerText.split('\\t')[0]).join('|')`);
// 下一页
await ev(`(()=>{const b=[...document.querySelectorAll('.paginator a,.paginator button')].find(x=>x.textContent.trim()==='›');if(b)b.click();return !!b})()`);
for (let i = 0; i < 10; i++) { if (await ev(`document.body.innerText.includes('Page 2 of 10')`) === true) break; await sleep(400); }
const first2 = await ev(`[...document.querySelectorAll('.quickgrid-table tbody tr')].slice(0,3).map(r=>r.innerText.split('\\t')[0]).join('|')`);
console.log('after next: page2 rows differ:', first1 !== first2, '| label:', await ev(`document.querySelector('.paginator')?.innerText?.replace(/\\s+/g,' ').slice(0,60)`));
// 按 Score 列排序
await ev(`(()=>{const th=[...document.querySelectorAll('.quickgrid-table th a,.quickgrid-table th button')].find(x=>/Score/i.test(x.textContent));if(th)th.click();return !!th})()`);
await sleep(1200);
console.log('score sort header clicked, first score now:', await ev(`document.querySelector('.quickgrid-table tbody tr td:nth-child(3)')?.innerText?.trim()?.replace(/\\s+/g,' ')`));
// 末页
await ev(`(()=>{const b=[...document.querySelectorAll('.paginator a,.paginator button')].find(x=>x.textContent.trim()==='»');if(b)b.click();return !!b})()`);
await sleep(1200);
console.log('last page label:', await ev(`document.querySelector('.paginator')?.innerText?.replace(/\\s+/g,' ').slice(0,60)`));
console.log('exceptions:', exErr);
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
