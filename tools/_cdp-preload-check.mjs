// tools/_cdp-preload-check.mjs — 验证答题后 __cdrPreloadImage 生效（link 出现且 img 已进缓存）
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9246;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-pre-'));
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
const cmd = (method, params = {}, to = 8000) => new Promise(res => { const mid = ++id; const tm = setTimeout(() => { pend.delete(mid); res({ timeout: true }); }, to); pend.set(mid, m => { clearTimeout(tm); res(m); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR ' + JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 200)); };
await cmd('Runtime.enable'); await cmd('Page.enable');

// 只抽带图的题：用 category Signalisation（题题有图）
await cmd('Page.navigate', { url: BASE + 'quiz?count=8&category=Signalisation&vehicle=auto' });
for (let i = 0; i < 40; i++) { if (await ev(`document.querySelectorAll('.mud-button-root').length >= 3 && document.body.innerText.includes('Question')`) === true) break; await sleep(1500); }
await sleep(1500);
// 答题 → 翻到下一题（最多尝试 4 次，兼容多选题需先 VALIDER 的情况）
for (let a = 0; a < 4; a++) {
    const done = await ev(`(()=>{const t=document.body.innerText;if(/CORRECTES/.test(t))return 'results';
      const nx=[...document.querySelectorAll('.mud-button-root')].find(x=>x.innerText.toUpperCase().includes('SUIVANTE'));if(nx){nx.click();return 'next';}
      const val=[...document.querySelectorAll('.mud-button-root')].find(x=>x.innerText.toUpperCase().includes('VALIDER'));
      const opts=[...document.querySelectorAll('.mud-button-root')].filter(x=>/^[A-D]\\s/.test(x.innerText));
      if(val){ if(val.disabled || val.hasAttribute('disabled') || /disabled/i.test(val.className)){ const un=opts.filter(o=>!/mud-button-filled/i.test(o.className)); if(un.length){un.slice(0,2).forEach(o=>o.click());return 'pick';} } val.click(); return 'validate'; }
      if(opts.length){opts[0].click();return 'answer';}return 'wait';})()`);
    console.log(`  attempt ${a}: ${done}`);
    if (done === 'next' || done === 'results') break;
    await sleep(1200);
}
await sleep(1800);
console.log('PAGE SNIPPET:', String(await ev(`document.body.innerText.substring(0, 300)`)).replace(/\n/g, ' | '));
console.log('BUTTONS:', String(await ev(`[...document.querySelectorAll('.mud-button-root')].map(b=>JSON.stringify(b.innerText.substring(0,30))).join(' ; ')`)));
console.log('preload link present:', await ev(`!!document.querySelector('link[data-cdr-preload]')`));
console.log('preload href:', await ev(`(document.querySelector('link[data-cdr-preload]')||{}).href || '(none)'`));
console.log('img resources:', await ev(`JSON.stringify(performance.getEntriesByType('resource').filter(e=>e.name.includes('/img/')).map(e=>e.name.split('/').pop().slice(0,40)))`));
console.log('errors:', errs.length, errs.slice(0, 2));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
