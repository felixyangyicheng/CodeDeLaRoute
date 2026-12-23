// tools/cdp-study-nav-smoke.mjs â€” å¤çŽ°: exam æ¨¡å¼è¿›è¡Œä¸­å¯¼èˆªåˆ° /study æ˜¯å¦å¡æ­» (CDP over raw WebSocket)
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const START = process.argv[2] || 'https://felixyangyicheng.github.io/CodeDeLaRoute/quiz?exam=true&vehicle=auto';
const NAV = process.argv[3] || 'study';
const PORT = 9223;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'cdr-cdp-'));

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  `--user-data-dir=${prof}`, `--remote-debugging-port=${PORT}`, 'about:blank',
], { stdio: 'ignore' });

async function waitForDevtools() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return r.json(); } catch {}
    await sleep(500);
  }
  throw new Error('devtools not up');
}
await waitForDevtools();

const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(START)}`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0; const pending = new Map(); const exceptions = []; const consoleErrs = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    exceptions.push(d.exception?.description || d.text);
  } else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
    consoleErrs.push(m.params.args.map(a => a.description ?? a.value).join(' '));
  }
};
function cmd(method, params = {}, timeoutMs = 3000) {
  return new Promise((res) => {
    const mid = ++id;
    const timer = setTimeout(() => { pending.delete(mid); res({ timeout: true }); }, timeoutMs);
    pending.set(mid, m => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
}
const evaluate = async expr => {
  const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true }, 4000);
  if (r.timeout) return { blocked: true };
  return { value: r.result?.result?.value, err: r.result?.exceptionDetails?.exception?.description };
};

await cmd('Runtime.enable'); await cmd('Page.enable');

// 1. ç­‰å¾…è€ƒè¯•æ¨¡å¼æ¸²æŸ“å‡º "Question"
let quizReady = false;
for (let i = 0; i < 40; i++) {
  const r = await evaluate(`/document.body.innerText.includes('Question')/.test(document.body.innerText) && !/Chargement/.test(document.querySelector('#app')?.className||'') ? document.body.innerText.slice(0,60) : null`);
  if (r.blocked) { console.log('[warn] evaluate blocked while booting'); }
  else if (r.value) { quizReady = true; console.log('[ok] quiz/exam rendered:', String(r.value).replace(/\n/g, ' | ')); break; }
  await sleep(750);
}
if (!quizReady) { console.log('[fail] quiz never rendered'); }

// 2. æ¨¡æ‹Ÿç­”é¢˜ä¸¤æ¬¡ï¼ˆç‚¹ç¬¬ä¸€ä¸ªé€‰é¡¹æŒ‰é’®ï¼‰ï¼Œä¿æŒ"è€ƒè¯•ä¸­"çŠ¶æ€
for (let n = 0; n < 2; n++) {
  const c = await evaluate(`(()=>{const b=[...document.querySelectorAll('.mud-button-root')].filter(x=>/^[A-D]/.test(x.innerText.trim()));if(b.length){b[0].click();return 'clicked '+b[0].innerText.slice(0,1);}return 'no options';})()`);
  console.log(`[answer ${n}]`, c.value ?? c);
  await sleep(900);
}
const mid = await evaluate(`document.body.innerText.slice(0,80).replace(/\\n/g,' | ')`);
console.log('[mid-state]', mid.blocked ? 'MAIN THREAD BLOCKED' : mid.value);

// 3. SPA å¯¼èˆªåˆ° studyï¼šç‚¹å‡» NavMenu çš„ <a href="study">
const nav = await evaluate(`(()=>{const a=[...document.querySelectorAll('a')].find(a=>(a.getAttribute('href')||'').replace(/\\/$/,'').endsWith('${NAV}'));if(a){a.click();return 'clicked '+a.getAttribute('href');}return 'ANCHOR NOT FOUND: '+[...document.querySelectorAll('a')].map(x=>x.getAttribute('href')).join(',');})()`);
console.log('[nav]', nav.blocked ? 'BLOCKED during click!' : nav.value);

// 4. è§‚å¯Ÿ study æ˜¯å¦åœ¨ 6 ç§’å†…å‡ºçŽ°ï¼ˆevaluate è¶…æ—¶ = ä¸»çº¿ç¨‹å¡æ­»ï¼‰
let outcome = 'TIMEOUT/FREEZE';
for (let i = 0; i < 12; i++) {
  await sleep(500);
  const r = await evaluate(`document.body.innerText.includes('Mode Ã‰tude') ? 'STUDY OK: '+document.body.innerText.slice(0,80).replace(/\\n/g,' | ') : 'not-yet: '+document.body.innerText.slice(0,60).replace(/\\n/g,' | ')`);
  if (r.blocked) { console.log(`[t+${(i+1)*0.5}s] evaluate BLOCKED (main thread busy)`); continue; }
  if (r.value && r.value.startsWith('STUDY OK')) { outcome = r.value; break; }
  console.log(`[t+${(i+1)*0.5}s]`, r.value);
}
console.log('\n===== RESULT:', outcome);
const crit = consoleErrs.filter(e => String(e).includes('crit:') || String(e).includes('Unhandled'));
console.log('===== render-critical errors:', crit.length);
const studyState = await evaluate(`(()=>{const t=document.body.innerText;return JSON.stringify({etude:t.includes('Mode Ã‰tude'),opt:/Bonne rÃ©ponse|Choix (unique|multiple)/.test(t),errBar:!!document.querySelector('#blazor-error-ui')&&getComputedStyle(document.querySelector('#blazor-error-ui')).display!=='none',q:/Question\\s*\\d+|Question/.test(t)})})()`);
console.log('===== study state:', studyState.value ?? studyState);
console.log('===== exceptions:', exceptions.length);
exceptions.slice(0, 5).forEach(e => console.log('  EXC:', String(e).slice(0, 400)));
console.log('===== console errors:', consoleErrs.length);
consoleErrs.slice(0, 3).forEach(e => console.log('  ERR:\n' + String(e).slice(0, 1600)));

ws.close(); edge.kill('SIGKILL'); process.exit(0);
