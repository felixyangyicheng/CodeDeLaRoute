// tools/_selfhost-fonts.mjs — 一次性：把 Google Fonts 的 Inter（latin 子集）落地到 wwwroot/fonts
// 生成 wwwroot/css/fonts.css（font-display: swap），index.html 从此零外部 CSS 阻塞。
// 用法: node tools/_selfhost-fonts.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

// 可变字体轴请求 → 单个 woff2 覆盖 100–900（比 6 个静态字重省 ~180KB）
const CSS_URL = `https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap`;
// 现代 Chrome UA → woff2 + 按 unicode-range 分块（只要 latin）
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const css = await (await fetch(CSS_URL, { headers: { 'user-agent': UA } })).text();

const faces = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g)]
    .map(m => ({ subset: m[1], body: m[2] }))
    .filter(f => f.subset === 'latin');
if (!faces.length) { console.error('aucun @font-face latin trouvé — UA insufficient?'); process.exit(1); }

await mkdir(join('wwwroot', 'fonts'), { recursive: true });
const out = [];
const seen = new Map(); // url -> file (dedup: variable font shares one file across weight ranges)
for (const { body } of faces) {
    const weight = /font-weight:\s*([\d ]+)/.exec(body)?.[1]?.trim();
    const style = /font-style:\s*(\w+)/.exec(body)?.[1] || 'normal';
    const url = /src:\s*url\((https:[^)]+\.woff2)\)/.exec(body)?.[1];
    const urange = /unicode-range:\s*([^;]+);/.exec(body)?.[1];
    if (!weight || !url) continue;
    let file = seen.get(url);
    if (!file) {
        file = weight.includes(' ') ? 'inter-var-latin.woff2' : `inter-${weight}-${style}.woff2`;
        const res = await fetch(url, { headers: { 'user-agent': UA } });
        if (!res.ok) { console.error(`FAIL ${url}: ${res.status}`); continue; }
        const buf = Buffer.from(await res.arrayBuffer());
        await writeFile(join('wwwroot', 'fonts', file), buf);
        seen.set(url, file);
        process.stdout.write(`+ ${file} (${(buf.length / 1024).toFixed(1)}KB) `);
    }
    out.push(`@font-face{font-family:'Inter';font-style:${style};font-weight:${weight};font-display:swap;src:url('../fonts/${file}') format('woff2');unicode-range:${urange};}`);
}
await writeFile(join('wwwroot', 'css', 'fonts.css'),
    `/* Inter auto-hébergée (sous-ensemble latin) — généré par tools/_selfhost-fonts.mjs ; remplace le <link> Google Fonts bloquant */\n` + out.join('\n') + '\n');
console.log(`\n${out.length} faces → wwwroot/css/fonts.css`);
