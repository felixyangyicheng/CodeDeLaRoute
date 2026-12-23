// tools/_cdp-stats-final.mjs — 最终验证：termes→statistics 计时 + 页面截图
// 用法: node tools/_cdp-stats-final.mjs [baseUrl] [轮数] [输出截图路径]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const REPS = Number(process.argv[3] || 3);
const OUT = process.argv[4] || join(tmpdir(), 'cdr-stats.png');
const SEED = 100;
const PORT = 9238;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
    const prof = mkdtempSync(join(tmpdir(), 'cdr-final-'));
    const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--window-size=1100,1600',
        '--ignore-certificate-errors', `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pending = new Map(); let exErr = 0;
    ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
        else if (m.method === 'Runtime.exceptionThrown') { exErr++; console.log('   EX:', (m.params.exceptionDetails?.exception?.description || '').split('\n')[0]); }
    };
    const cmd = (method, params = {}, t = 40000) => new Promise(res => {
        const mid = ++id; const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
        pending.set(mid, m => { clearTimeout(timer); res(m); });
        ws.send(JSON.stringify({ id: mid, method, params }));
    });
    const ev = async (expr, t = 4000) => {
        const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }, t);
        if (r.timeout) return { blocked: true };
        if (r.result?.exceptionDetails) return { err: r.result.exceptionDetails.exception?.description || 'err' };
        return { value: r.result?.result?.value };
    };
    await cmd('Runtime.enable'); await cmd('Page.enable');
    await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{try{if(!localStorage.getItem('cdlr_history')){const h=[];const cats=['Toutes','Signalisation','Priorité','Vitesse','Alcool et Stupéfiants'];for(let i=0;i<${SEED};i++){h.push({Date:new Date(Date.now()-i*3600000).toISOString(),Category:cats[i%5],TotalQuestions:40,CorrectAnswers:20+(i%20),Score:50+(i%40),Duration:'00:'+String(10+i%50).padStart(2,'0')+':00'})}localStorage.setItem('cdlr_history',JSON.stringify(h));}}catch(e){}})();` });

    await cmd('Page.navigate', { url: BASE + 'termes' });
    let ready = false;
    for (let i = 0; i < 50 && !ready; i++) { ready = (await ev(`document.body.innerText.includes('Exercices par termes')`, 3000)).value === true; if (!ready) await sleep(1500); }
    console.log(`termes ready=${ready}`);
    await sleep(800);

    const times = [];
    for (let rep = 1; rep <= REPS; rep++) {
        await ev(`window.__t0=performance.now();'ok'`);
        await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'').split('?')[0]==='statistics');if(a)a.click();})()`);
        let appeared = -1;
        const t0 = Date.now();
        while (Date.now() - t0 < 30000) {
            const r = await ev(`document.body.innerText.includes('Mes Statistiques')?(performance.now()-window.__t0):-1`, 2000);
            if (r.blocked) continue;
            if (r.value >= 0) { appeared = Math.round(r.value); break; }
            await sleep(150);
        }
        times.push(appeared);
        console.log(`rep${rep} termes→statistics: ${appeared}ms`);
        if (rep === REPS) break;
        await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'').split('?')[0]==='termes');if(a)a.click();})()`);
        for (let i = 0; i < 20; i++) { if ((await ev(`document.body.innerText.includes('Exercices par termes')`, 2000)).value) break; await sleep(300); }
        await sleep(400);
    }
    await sleep(1200);
    const shot = await cmd('Page.captureScreenshot', { format: 'png' }, 30000);
    if (shot.result?.data) { writeFileSync(OUT, Buffer.from(shot.result.data, 'base64')); console.log('screenshot:', OUT); }
    const chips = await ev(`document.querySelectorAll('.cdr-chip-static').length`);
    console.log(`static chips in grid: ${chips.value}, render exceptions: ${exErr}`);
    ws.close(); edge.kill('SIGKILL');
    try { rmSync(prof, { recursive: true, force: true }); } catch {}
}
main().catch(e => { console.error('driver error:', e); process.exit(2); });
