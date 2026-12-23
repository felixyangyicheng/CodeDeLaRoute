// tools/_cdp-termes-count.mjs — 验证 Termes 选中计数/按钮文案随选择联动（P4 重构后语义不变）
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = (process.argv[2] || 'https://localhost:5001/').replace(/\/?$/, '/');
const PORT = 9257;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-tc-'));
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
const cmd = (method, params = {}, to = 15000) => new Promise(res => { const mid = ++id; const tm = setTimeout(() => { pend.delete(mid); res({ timeout: true }); }, to); pend.set(mid, m => { clearTimeout(tm); res(m); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR ' + JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 160)); };
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Page.navigate', { url: BASE + 'termes' });
for (let i = 0; i < 40; i++) { if (await ev(`document.body.innerText.includes('questions disponibles')`) === true) break; await sleep(1500); }
await sleep(1200);
const grab = async () => await ev(`(document.body.innerText.match(/(\\d+) questions disponibles/)||[])[1] + '|' + (([...document.querySelectorAll('.mud-button-root')].find(b=>/COMMENCER/i.test(b.innerText))||{}).innerText||'?').split('\\n')[0]`);
console.log('none selected :', await grab());
await ev(`(()=>{const c=[...document.querySelectorAll('.mud-chip')];if(c.length){c[0].click();}return 1})()`);
await sleep(1200);
console.log('one selected  :', await grab());
await ev(`(()=>{const c=[...document.querySelectorAll('.mud-chip')];if(c.length>1){c[1].click();}return 1})()`);
await sleep(1200);
console.log('two selected  :', await grab());
await ev(`(()=>{const c=[...document.querySelectorAll('.mud-chip')];if(c.length>2){c[2].click();}return 1})()`);
await sleep(1200);
console.log('three clicks  :', await grab());   // 若两次生效 → “N termes sélectionnés” 分支
console.log('exceptions    :', errs.length, errs.slice(0, 2));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
