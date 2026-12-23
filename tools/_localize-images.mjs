// tools/_localize-images.mjs — 一次性：下载题库外链图片到 wwwroot/img 并把 JSON 中的 URL 重写为相对路径
// 用法: node tools/_localize-images.mjs
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const DATA = ['questions.json', 'questions_auto_supplement.json', 'questions_moto.json', 'questions_moto_supplement.json']
    .map(f => join('wwwroot', 'data', f));
const IMGDIR = join('wwwroot', 'img');

const nameFor = url => {
    const u = new URL(url);
    if (u.hostname.includes('wikimedia')) {
        const base = decodeURIComponent(u.pathname.split('/').pop());      // France_road_sign_A1a.svg
        return base.replace(/'/g, '-').replace(/\s+/g, '_');
    }
    // unsplash: photo-<id> (content is jpeg)
    const id = u.pathname.split('/').pop();
    return id.includes('.') ? id : id + '.jpg';
};

const uniq = new Map(); // url -> filename
for (const f of DATA) {
    const txt = await readFile(f, 'utf8');
    for (const m of txt.matchAll(/https?:\/\/[^"\\\s]+/g)) uniq.set(m[0], nameFor(m[0]));
}
console.log(`unique urls: ${uniq.size}`);
await mkdir(IMGDIR, { recursive: true });

let ok = 0, failed = [];
for (const [url, file] of uniq) {
    const out = join(IMGDIR, file);
    try {
        let existing = null;
        try { existing = await stat(out); } catch {}
        if (existing && existing.size > 1000) { ok++; continue; }
        const res = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'cdlr-localize/1.0 (offline PWA build step)' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1000) throw new Error(`too small: ${buf.length}B`);
        await writeFile(out, buf);
        ok++;
        process.stdout.write(`ok ${file} (${(buf.length / 1024).toFixed(0)}KB)  `);
    } catch (e) {
        failed.push([url, e.message]);
        process.stdout.write(`FAIL ${file}: ${e.message}  `);
    }
}
console.log(`\ndownloaded: ${ok}/${uniq.size}`);

// 仅当全部成功才重写 JSON，避免半本地化状态
if (failed.length) {
    console.log('FAILED (JSON not rewritten):');
    failed.forEach(([u, m]) => console.log('  ', m, u));
    process.exit(1);
}
for (const f of DATA) {
    let txt = await readFile(f, 'utf8');
    let n = 0;
    for (const [url, file] of uniq) {
        const esc = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        txt = txt.replace(new RegExp(esc, 'g'), () => { n++; return `img/${file}`; });
    }
    await writeFile(f, txt);
    console.log(`${f}: rewrote ${n} refs`);
}
console.log('DONE');
