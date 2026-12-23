// tools/cdp-quiz-flow-smoke.mjs â€” éªŒè¯ç­”é¢˜â†’ç»“æžœé¡µâ†’ã€ŒVoir le dÃ©tailã€å›žé¡¾åŒºæ­£å¸¸
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9224;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-cdp2-'));
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });

for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {} await sleep(500); }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('https://felixyangyicheng.github.io/CodeDeLaRoute/quiz?count=5&vehicle=auto')}`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const crit = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error' && /crit:|Unhandled/.test(JSON.stringify(m.params.args))) crit.push('crit');
};
const cmd = (method, params = {}, t = 4000) => new Promise(res => {
  const mid = ++id; const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, t);
  pending.set(mid, m => { clearTimeout(timer); res(m); });
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const ev = async expr => { const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }); return r.timeout ? 'BLOCKED' : (r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description); };
await cmd('Runtime.enable'); await cmd('Page.enable');

// ç­”å®Œ 5 é¢˜ï¼ˆå•é€‰è‡ªåŠ¨è·³é¢˜ï¼›å¤šé€‰ç‚¹ Validerï¼‰
for (let n = 0; n < 25; n++) {
  const s = await ev(`(()=>{if(/CORRECTES/.test(document.body.innerText))return 'RESULTS';` +
    `const nx=[...document.querySelectorAll('.mud-button-root')].find(x=>{const t=x.innerText.trim().toUpperCase();return t.startsWith('SUIVANTE')||t.includes('RÃ‰SULTATS');});if(nx){nx.click();return 'next';}` +
    `const val=[...document.querySelectorAll('.mud-button-root')].find(x=>x.innerText.includes('VALIDER'));` +
    `const opts=[...document.querySelectorAll('.mud-button-root')].filter(x=>/^[A-D]\\s/.test(x.innerText));` +
    `if(val){const un=opts.find(o=>!o.className.includes('filled'));if(un){un.click();return 'pick';}val.click();return 'validated';}` +
    `if(opts.length){opts[0].click();return 'answered';}return 'waiting';})()`);
  console.log(`[step ${n}]`, s);
  if (s === 'RESULTS') break;
  await sleep(1200);
}
// å±•å¼€å›žé¡¾
await ev(`(()=>{const b=[...document.querySelectorAll('.mud-button-root')].find(x=>x.innerText.toUpperCase().includes('VOIR LE'));if(b){b.click();return 'opened';}return 'no button';})()`);
await sleep(1500);
const review = await ev(`(()=>{const t=document.body.innerText;return JSON.stringify({has1:/\\b1\\./.test(t),has2:/\\b2\\./.test(t),has5:/\\b5\\./.test(t),explications:(t.match(/ðŸ’¡/g)||[]).length,sample:t.slice(t.indexOf('CORRECTES'),t.indexOf('CORRECTES')+40).replace(/\\n/g,' ')})})()`);
console.log('[review]', review);
console.log('[crit errors]', crit.length);
ws.close(); edge.kill('SIGKILL'); process.exit(0);
