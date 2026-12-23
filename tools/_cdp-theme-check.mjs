// tools/_cdp-theme-check.mjs — 验证亮/暗切换：默认值、开关、持久化、刷新恢复、截图
// 用法: node tools/_cdp-theme-check.mjs [baseUrl] [截图目录]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const SHOTS = process.argv[3] || tmpdir();
const PORT = 9242;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
    const prof = mkdtempSync(join(tmpdir(), 'cdr-theme-'));
    const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
        '--ignore-certificate-errors', '--window-size=1280,900',
        `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pending = new Map(); const errs = [];
    ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
        else if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 140));
    };
    const cmd = (method, params = {}, t = 40000) => new Promise(res => {
        const mid = ++id; const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
        pending.set(mid, m => { clearTimeout(timer); res(m); });
        ws.send(JSON.stringify({ id: mid, method, params }));
    });
    const ev = async (expr, t = 5000) => {
        const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, t);
        if (r.timeout) return 'BLOCKED';
        if (r.result?.exceptionDetails) return 'ERR:' + (r.result.exceptionDetails.exception?.description || '').slice(0, 120);
        return r.result?.result?.value;
    };
    const state = async () => JSON.parse(await ev(`JSON.stringify({theme:document.documentElement.dataset.theme,bg:getComputedStyle(document.body).backgroundColor,paper:getComputedStyle(document.querySelector('.mud-paper')||document.body).backgroundColor,switchOn:!!document.querySelector('.mud-switch-input')?.checked,pref:localStorage.getItem('cdlr_theme')})`) || '{}');
    await cmd('Runtime.enable'); await cmd('Page.enable');

    await cmd('Page.navigate', { url: BASE });
    for (let i = 0; i < 50; i++) { if (await ev(`document.body.innerText.includes('Type de véhicule')`) === true) break; await sleep(1500); }
    await sleep(1200);
    console.log('initial   :', JSON.stringify(await state()));
    await cmd('Page.captureScreenshot', { format: 'png' }).then(s => s.result?.data && writeFileSync(join(SHOTS, 'theme-initial.png'), Buffer.from(s.result.data, 'base64')));

    // 点开关（MudSwitch input）
    console.log('toggle 1  :', await ev(`(()=>{const i=document.querySelector('.mud-switch-input');if(!i)return 'NO SWITCH';i.click();return 'clicked'})()`));
    await sleep(1200);
    console.log('after     :', JSON.stringify(await state()));
    await cmd('Page.captureScreenshot', { format: 'png' }).then(s => s.result?.data && writeFileSync(join(SHOTS, 'theme-toggled.png'), Buffer.from(s.result.data, 'base64')));

    // 刷新：应恢复切换后的主题（localStorage）
    await cmd('Page.navigate', { url: BASE });
    for (let i = 0; i < 50; i++) { if (await ev(`document.body.innerText.includes('Type de véhicule')`) === true) break; await sleep(1500); }
    await sleep(1000);
    console.log('after RLD :', JSON.stringify(await state()));

    // 切回，验证双向往返
    await ev(`document.querySelector('.mud-switch-input')?.click()`);
    await sleep(1200);
    console.log('toggle 2  :', JSON.stringify(await state()));

    // 主题变量真的换了两套调色板？抽查两个关键 CSS 变量
    console.log('palette   :', await ev(`JSON.stringify({primary:getComputedStyle(document.body).getPropertyValue('--mud-palette-primary').trim(),bg:getComputedStyle(document.body).getPropertyValue('--mud-palette-background').trim()})`));
    console.log('exceptions:', errs.length, errs.slice(0, 3));
    ws.close(); edge.kill('SIGKILL');
    try { rmSync(prof, { recursive: true, force: true }); } catch {}
    console.log('shots:', join(SHOTS, 'theme-initial.png'), '|', join(SHOTS, 'theme-toggled.png'));
}
main().catch(e => { console.error('driver error:', e); process.exit(2); });
