// tools/_probe-panel.mjs — 读 /statistics 错误面板文本（第 6 步调试用）
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9245;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-err-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--ignore-certificate-errors',
    `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(400); }
const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pend = new Map();
const logs = [];
ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 400));
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '').slice(0, 300));
};
const cmd = (method, params = {}, to = 8000) => new Promise(res => { const mid = ++id; const tm = setTimeout(() => { pend.delete(mid); res({ timeout: true }); }, to); pend.set(mid, m => { clearTimeout(tm); res(m); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? 'ERR ' + JSON.stringify(r.result?.exceptionDetails || {}).slice(0, 250)); };
await cmd('Runtime.enable');
await cmd('Page.enable');
await cmd('Page.navigate', { url: 'https://localhost:5001/statistics' });
for (let i = 0; i < 30; i++) { if (String(await ev(`document.body.innerText`)).includes('Oups')) break; await sleep(1500); }
console.log('PAGE TEXT >>>');
console.log(await ev('document.body.innerText.substring(0, 700)'));
console.log('CODE >>>', await ev(`(document.querySelector('code')||{}).textContent || '(none)'`));
console.log('--- console tail ---');
logs.slice(-8).forEach(l => console.log('  ', l));
ws.close(); edge.kill('SIGKILL');
try { rmSync(prof, { recursive: true, force: true }); } catch {}
process.exit(0);
