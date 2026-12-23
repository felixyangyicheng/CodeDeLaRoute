// tools/cdp-navigation-audit.mjs — 全站路由导航审计（headless Edge + CDP）
// 覆盖三层场景：A) 每个路由冷启动渲染  B) 依次 SPA 点击侧边栏全部链接（离开进行中考试的计时器场景）
// C) history.back 回退。断言：目标页面标记出现、evaluate 不被阻塞、无新增渲染错误。
// 用法: node tools/cdp-navigation-audit.mjs [baseUrl]   (Node >= 22, Windows + Edge)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://felixyangyicheng.github.io/CodeDeLaRoute/').replace(/\/?$/, '/');
const PORT = 9230;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MARKERS = {
    '': 'Type de véhicule',
    'quiz': 'Question',
    'quiz-termes': 'Question',
    'study': 'Mode Étude',
    'termes': 'Exercices par termes',
    'statistics': 'Mes Statistiques',
    'not-found': 'Page introuvable',
};
const markerFor = href => MARKERS[(href.split('?')[0] || '').replace(/^\//, '')] ?? null;

async function main() {
    const prof = mkdtempSync(join(tmpdir(), 'cdr-audit-'));
    const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
        `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });

    for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

    let id = 0;
    const pending = new Map();
    let newErrors = [];
    const IGNORE = /THREE\.|deprecated|PCFSoftShadowMap|favicon|Failed to load resource/i;
    ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
        else if (m.method === 'Runtime.exceptionThrown') {
            const s = m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'exception';
            if (!IGNORE.test(s)) newErrors.push(s.split('\n')[0]);
        } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
            const s = m.params.args.map(a => a.description ?? a.value ?? '').join(' ');
            if (!IGNORE.test(s)) newErrors.push(s.split('\n')[0]);
        }
    };
    const cmd = (method, params = {}, t = 4000) => new Promise(res => {
        const mid = ++id;
        const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
        pending.set(mid, m => { clearTimeout(timer); res(m); });
        ws.send(JSON.stringify({ id: mid, method, params }));
    });
    const ev = async expr => {
        const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }, 3500);
        if (r.timeout) return { blocked: true };
        if (r.result?.exceptionDetails) return { err: 1 };
        return { value: r.result?.result?.value };
    };
    const textHas = async marker => (await ev(`document.body.innerText.includes(${JSON.stringify(marker)})`)).value === true;

    async function waitReady(marker, budgetMs = 30000) {
        let blocked = 0;
        const t0 = Date.now();
        while (Date.now() - t0 < budgetMs) {
            const r = await ev(`document.body.innerText.includes(${JSON.stringify(marker)})`);
            if (r.blocked) { if (++blocked >= 3) return 'FREEZE'; }
            else if (r.value) return 'OK';
            await sleep(700);
        }
        return newErrors.length ? 'ERRORS' : 'TIMEOUT';
    }

    await cmd('Runtime.enable');
    await cmd('Page.enable');

    const results = [];
    const run = async (label, fn) => {
        const before = newErrors.length;
        const status = await fn();
        const errs = newErrors.slice(before);
        results.push({ label, status, errs });
        console.log(`[${status.padEnd(6)}] ${label}${errs.length ? '  +' + errs.length + ' err: ' + errs[0].slice(0, 140) : ''}`);
        return status;
    };

    // ---------- A. 每个路由冷启动 ----------
    const coldRoutes = ['', 'quiz?count=10&vehicle=auto', 'quiz?exam=true&vehicle=auto', 'quiz?exam=true&vehicle=moto',
        'quiz-termes?count=10&vehicle=auto&termes=vitesse', 'study', 'study?vehicle=moto', 'termes', 'statistics', 'xyz-inconnu'];
    for (const route of coldRoutes) {
        await cmd('Page.navigate', { url: BASE + route }, 8000);
        const marker = markerFor(route === 'xyz-inconnu' ? 'not-found' : route);
        await run(`cold  ${route || '(home)'}`, () => waitReady(marker, 35000));
    }

    // ---------- B. SPA 遍历：从 home 依次点击侧边栏所有锚点 ----------
    await cmd('Page.navigate', { url: BASE }, 8000);
    await waitReady('Type de véhicule', 35000);
    const anchorsRes = await ev(`JSON.stringify([...new Set([...document.querySelectorAll('a')].map(a=>a.getAttribute('href')).filter(h=>h&&!h.startsWith('http')&&!h.startsWith('#')))])`);
    const anchors = JSON.parse(anchorsRes.value || '[]');
    console.log(`(found ${anchors.length} app anchors)`);
    for (const href of anchors) {
        const marker = markerFor(href);
        if (!marker) continue;
        await run(`spa   home-queue → ${href.slice(0, 52)}`, async () => {
            await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>x.getAttribute('href')===${JSON.stringify(href)});if(a){a.click();return 1}return 0})()`);
            const s = await waitReady(marker, 12000);
            return s;
        });
        await sleep(400);
    }

    // ---------- B2. 离开进行中考试（计时器活跃）→ 每个其它路由 ----------
    const fromExam = ['study', 'termes', 'statistics', ''];
    for (const dest of fromExam) {
        await cmd('Page.navigate', { url: BASE + 'quiz?exam=true&vehicle=auto' }, 8000);
        await waitReady('Question', 35000);
        // 答一题让状态机运转，再立即切走
        await ev(`(()=>{const b=[...document.querySelectorAll('.mud-button-root')].filter(x=>/^[A-D]\\s/.test(x.innerText));if(b.length)b[1].click();})()`);
        await sleep(600);
        const marker = markerFor(dest);
        const s = await run(`exam(20s timer) → ${dest || '(home)'}`, async () => {
            await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'').split('?')[0]===${JSON.stringify(dest)});if(a)a.click();})()`);
            return waitReady(marker, 12000);
        });
        if (s !== 'OK') continue;
    }

    // ---------- C. 浏览器历史回退 ----------
    await cmd('Page.navigate', { url: BASE }, 8000);
    await waitReady('Type de véhicule', 35000);
    await ev(`(()=>{const a=[...document.querySelectorAll('a')].find(x=>(x.getAttribute('href')||'')==='statistics');if(a)a.click();})()`);
    await waitReady('Mes Statistiques', 12000);
    await run('history.back → home', async () => { await ev(`history.back()`); return waitReady('Type de véhicule', 12000); });
    await run('history.forward → statistics', async () => { await ev(`history.forward()`); return waitReady('Mes Statistiques', 12000); });

    // ---------- 汇总 ----------
    const failed = results.filter(r => r.status !== 'OK');
    console.log('\n===== SUMMARY:', `${results.length - failed.length}/${results.length} OK`);
    if (failed.length) failed.forEach(f => console.log('  FAIL:', f.label, f.status, (f.errs[0] || '').slice(0, 200)));
    ws.close(); edge.kill('SIGKILL');
    try { rmSync(prof, { recursive: true, force: true }); } catch {}
    process.exit(failed.length ? 1 : 0);
}
main().catch(e => { console.error('driver error:', e); process.exit(2); });
