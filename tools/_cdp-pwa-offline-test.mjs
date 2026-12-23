// tools/_cdp-pwa-offline-test.mjs — 验证发布版 Service Worker：预缓存 + 离线模式冷启动
// 用法: node tools/_cdp-pwa-offline-test.mjs [httpBaseUrl]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'http://127.0.0.1:8123/').replace(/\/?$/, '/');
const PORT = 9241;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
    const prof = mkdtempSync(join(tmpdir(), 'cdr-pwa-'));
    const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
        `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pending = new Map(); const swErrs = [];
    ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
        else if (m.method === 'Runtime.exceptionThrown') {
            const s = (m.params.exceptionDetails?.exception?.description || '').split('\n')[0];
            if (!/favicon/i.test(s)) swErrs.push(s.slice(0, 160));
        }
    };
    const cmd = (method, params = {}, t = 40000) => new Promise(res => {
        const mid = ++id; const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
        pending.set(mid, m => { clearTimeout(timer); res(m); });
        ws.send(JSON.stringify({ id: mid, method, params }));
    });
    const ev = async (expr, t = 6000) => {
        const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, t);
        if (r.timeout) return { blocked: true };
        if (r.result?.exceptionDetails) return { err: (r.result.exceptionDetails.exception?.description || '').slice(0, 200) };
        return { value: r.result?.result?.value };
    };
    await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Network.enable');

    // pass 1：在线加载，等待 SW 安装 + 预缓存完成
    await cmd('Page.navigate', { url: BASE });
    let ready = false;
    for (let i = 0; i < 40 && !ready; i++) { ready = (await ev(`document.body.innerText.includes('Type de véhicule')`, 3000)).value === true; if (!ready) await sleep(1500); }
    console.log('online boot:', ready);
    // 等 install 的 waitUntil 完成（预缓存 ~250 项）：轮询 cache 条目数直到连续两次相同（稳定）
    let entries = 0, last = -1;
    for (let i = 0; i < 90; i++) {
        const r = await ev(`caches.open('cdlr-v2').then(c=>c.keys()).then(k=>k.length)`);
        entries = r.value ?? entries;
        if (entries === last && entries > 50) break;
        last = entries;
        await sleep(1000);
    }
    const reg = await ev(`navigator.serviceWorker.ready.then(r=>({active:!!r.active, scope:r.scope}))`);
    console.log('precache entries:', entries, '| registration:', JSON.stringify(reg.value ?? reg));

    // pass 2：离线导航到 /statistics（先注入历史数据），验证从 SW 缓存冷启动
    await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{try{if(!localStorage.getItem('cdlr_history')){const h=[];for(let i=0;i<60;i++){h.push({Date:new Date(Date.now()-i*3600000).toISOString(),Category:'Sig'+(i%3),TotalQuestions:40,CorrectAnswers:20+(i%20),Score:50+(i%40),Duration:'00:'+String(10+i%50).padStart(2,'0')+':00'})}localStorage.setItem('cdlr_history',JSON.stringify(h));}}catch(e){}})();` });
    await cmd('Network.setOfflineMode', { value: true });
    await cmd('Page.navigate', { url: BASE + 'statistics' });
    let offlineOk = false;
    for (let i = 0; i < 40 && !offlineOk; i++) { offlineOk = (await ev(`document.body.innerText.includes('Mes Statistiques')`, 3000)).value === true; if (!offlineOk) await sleep(1500); }
    console.log('OFFLINE boot /statistics:', offlineOk ? 'OK' : 'FAIL');
    if (offlineOk) {
        console.log('offline rows rendered:', (await ev(`document.querySelectorAll('.cdr-chip-static').length`)).value);
        console.log('offline wasm resources:', JSON.stringify((await ev(`performance.getEntriesByType('resource').filter(e=>e.name.includes('.wasm')).slice(0,3).map(e=>({u:e.name.split('/').pop().slice(0,40),transferSize:e.transferSize}))`)).value ?? 'n/a'));
    }
    await cmd('Network.setOfflineMode', { value: false });
    console.log('errors:', swErrs.length, swErrs.slice(0, 4));
    ws.close(); edge.kill('SIGKILL');
    try { rmSync(prof, { recursive: true, force: true }); } catch {}
    process.exit(offlineOk && entries >= 90 ? 0 : 1); // 发布 manifest 过滤后为 96 项
}
main().catch(e => { console.error('driver error:', e); process.exit(2); });
