// tools/_cdp-stats-diag.mjs — 本地 Gateway 上复现 /termes→/statistics，抓取页面内 [DIAG] 计时与控制台
// 用法: node tools/_cdp-stats-diag.mjs [baseUrl] [轮数]   SEED=历史条数（默认100，0=空历史）
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const REPS = Number(process.argv[3] || 4);
const SEED = Number(process.env.SEED ?? 100);
const PORT = 9237;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
    const prof = mkdtempSync(join(tmpdir(), 'cdr-diag-'));
    const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
        '--ignore-certificate-errors', `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pending = new Map();
    ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
        else if (m.method === 'Runtime.consoleAPICalled') {
            const s = m.params.args.map(a => a.value ?? a.description ?? '').join(' ');
            if (/\[DIAG\]/.test(s)) console.log(`   console: ${s}`);
        } else if (m.method === 'Runtime.exceptionThrown') {
            console.log('   EX: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '').split('\n')[0]);
        }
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

    // 在每次新文档最早时刻写入 localStorage（避免等待 Blazor boot）
    if (SEED > 0) {
        await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{try{if(!localStorage.getItem('cdlr_history')){const h=[];const cats=['Toutes','Signalisation','Priorité','Vitesse','Alcool et Stupéfiants'];for(let i=0;i<${SEED};i++){h.push({Date:new Date(Date.now()-i*3600000).toISOString(),Category:cats[i%5],TotalQuestions:40,CorrectAnswers:20+(i%20),Score:50+(i%40),Duration:'00:'+String(10+i%50).padStart(2,'0')+':00'})}localStorage.setItem('cdlr_history',JSON.stringify(h));}}catch(e){}})();` });
    }

    await cmd('Page.navigate', { url: BASE + 'termes' });
    let ready = false;
    for (let i = 0; i < 50 && !ready; i++) {
        ready = (await ev(`document.body.innerText.includes('Exercices par termes')`, 3000)).value === true;
        if (!ready) await sleep(1500);
    }
    console.log(`termes ready=${ready}`);
    if (!ready) { ws.close(); edge.kill('SIGKILL'); rmSync(prof, { recursive: true, force: true }); return; }
    await sleep(1000);

    for (let rep = 1; rep <= REPS; rep++) {
        await ev(`window.__t0=performance.now();'ok'`);
        await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'').split('?')[0]==='statistics');console.log('[DIAG] CLICK t='+Date.now());if(a)a.click();})()`);
        let appeared = -1, blocked = 0, probes = 0;
        const t0 = Date.now();
        while (Date.now() - t0 < 30000) {
            const r = await ev(`document.body.innerText.includes('Mes Statistiques')?(performance.now()-window.__t0):-1`, 2000);
            probes++;
            if (r.blocked) { blocked++; continue; }
            if (r.value >= 0) { appeared = Math.round(r.value); console.log('   console: [DIAG] MARKER t=' + Date.now()); break; }
            await sleep(250);
        }
        console.log(`rep${rep} termes→statistics: marker=${appeared}ms blocked=${blocked}/${probes}`);
        await sleep(800);
        // 回 termes
        await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'').split('?')[0]==='termes');if(a)a.click();})()`);
        for (let i = 0; i < 20; i++) { if ((await ev(`document.body.innerText.includes('Exercices par termes')`, 2000)).value) break; await sleep(400); }
        await ev(`window.__t0=performance.now();'ok'`);
        // statistics → termes → statistics 再测离开方向成本（对照）：statistics 上直接点 home
        await sleep(500);
    }
    ws.close(); edge.kill('SIGKILL');
    try { rmSync(prof, { recursive: true, force: true }); } catch {}
}
main().catch(e => { console.error('driver error:', e); process.exit(2); });
