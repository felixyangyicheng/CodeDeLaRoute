// tools/_fix-dead-images.mjs — 给已死外链找替代图并重写 4 个题库 JSON：
//  · 路标 B14(50/80) / Crit'Air：Wikimedia Commons API 精确发现文件名后下载（带退避重试）
//  · 照片（Unsplash 已删）：复用同 category 兄弟题已下载成功的图（语义天然匹配；moto 固定用摩托车图）
// 用法: node tools/_fix-dead-images.mjs
import { readFile, writeFile, mkdir, stat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const DATA = ['questions.json', 'questions_auto_supplement.json', 'questions_moto.json', 'questions_moto_supplement.json']
    .map(f => join('wwwroot', 'data', f));
const IMGDIR = join('wwwroot', 'img');
const UA = { 'user-agent': 'cdlr-localize/1.0 (PWA offline build step)' };
const API = 'https://commons.wikimedia.org/w/api.php';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const nameFor = url => {
    const u = new URL(url);
    if (u.hostname.includes('wikimedia')) {
        const base = decodeURIComponent(u.pathname.split('/').pop());
        return base.replace(/'/g, '-').replace(/\s+/g, '_');
    }
    const id = u.pathname.split('/').pop();
    return id.includes('.') ? id : id + '.jpg';
};

// 已下载文件集（用于判断“兄弟题的图是否已本地化”）
const have = new Set(await readdir(IMGDIR));

const REPLACES = [
    // 已探明：Commons 上真实文件名为带括号的 B14 (50)/(80)（Special:FilePath 直连，不经受限的 API）
    { match: 'France_road_sign_B14_50.svg', kind: 'direct', title: 'France_road_sign_B14_(50).svg' },
    { match: 'France_road_sign_B14_80.svg', kind: 'direct', title: 'France_road_sign_B14_(80).svg' },
    { match: "Crit%27Air_vignette.svg", kind: 'sibling', file: 'questions.json', cat: 'Environnement', fallback: 'photo-1464219789935-c2d9d9aba644.jpg' },
    { match: 'photo-1564939558297-f8f68aa2d29e', kind: 'sibling', file: 'questions.json', cat: 'Priorité' },
    { match: 'photo-1544829728-e5cb9eed20a6', kind: 'sibling', file: 'questions.json', cat: 'Vitesse' },
    { match: 'photo-1473330694553-7babfd5ef4fa', kind: 'sibling', file: 'questions.json', cat: 'Éclairage' },
    { match: 'photo-1550355191-aa8a80b1a558', kind: 'sibling', file: 'questions.json', cat: 'Sécurité' },
    { match: 'photo-1621976360623-004223292274', kind: 'sibling', file: 'questions.json', cat: 'Signalisation' },
    { match: 'photo-1558980395-d8a3c7960ce6', kind: 'sibling', file: 'questions_moto.json', cat: 'Maîtrise' },
    { match: 'photo-1511316695145-8e0e01ef1469', kind: 'sibling', file: 'questions_moto.json', cat: 'Conduite' },
    { match: 'photo-1562157873-38bc5ca4e3c7', kind: 'sibling', file: 'questions_moto.json', cat: 'Mécanique', fallback: 'photo-1558981852-426c6c22a060.jpg' },
];

async function api(params, tries = 4) {
    for (let i = 0; i < tries; i++) {
        try {
            const res = await fetch(`${API}?${new URLSearchParams(params)}`, { headers: UA });
            const txt = await res.text();
            if (res.status === 429) { await sleep(10000 * (i + 1)); continue; }
            return JSON.parse(txt);
        } catch { await sleep(10000 * (i + 1)); }
    }
    throw new Error('commons API unreachable (rate limited)');
}

async function discoverTitle(r) {
    if (r.kind === 'discover') {
        const j = await api({ action: 'query', list: 'allimages', aiprefix: r.prefix, ailimit: 100 });
        const files = (j.query?.allimages || []).filter(f => /\.(svg|png|jpe?g)$/i.test(f.name) && r.must.every(m => f.name.includes(m)));
        if (!files.length) throw new Error(`allimages(${r.prefix}) no match for ${r.must}`);
        return files[0].name;
    }
    const j = await api({ action: 'query', list: 'search', srsearch: `filetitle:${r.search}`, srnamespace: 6, srlimit: 8 });
    const hit = (j.query?.search || []).map(s => s.title.replace(/^File:/, ''))
        .filter(t => /\.(svg|png|jpe?g)$/i.test(t) && r.must.every(m => t.includes(m)))[0];
    if (!hit) throw new Error(`search(${r.search}) no match`);
    return hit;
}

function firstSiblingFile(r) {
    // 在同一 JSON、同一 category 的题目里找一张已下载成功的外链图
    for (const txt of [r._json]) {
        for (const m of txt.matchAll(/"(https?:\/\/[^"\\]+)"/g)) {
            if (m[1].includes(r.match)) continue;
            const local = nameFor(m[1]);
            if (have.has(local)) {
                // 路标语义题（Signalisation）优先 svg 路标牌，避免拿到随机照片
                if (r.cat === 'Signalisation' && !/\.svg$/i.test(local)) continue;
                return local;
            }
        }
    }
    if (r.fallback && have.has(r.fallback)) return r.fallback;
    throw new Error(`no localized sibling for ${r.cat}`);
}

await mkdir(IMGDIR, { recursive: true });
const jsonTexts = {};
for (const f of DATA) jsonTexts[f] = await readFile(f, 'utf8');
// 给 sibling 类型预过滤：只在同 category 的题对象里找
for (const r of REPLACES) if (r.kind === 'sibling') {
    const full = jsonTexts[join('wwwroot', 'data', r.file)];
    const objs = full.split(/\},\s*\{/).filter(s => new RegExp(`"category"\\s*:\\s*"${r.cat}"`, 'i').test(s));
    r._json = objs.join('}__{') || full;   // 该 category 没有带图题时退回全文件搜索
}

const mapping = [];
for (const r of REPLACES) {
    try {
        if (r.kind === 'sibling') {
            const file = firstSiblingFile(r);
            mapping.push([r.match, file]);
            console.log(`REUSE    ${r.match} -> img/${file}`);
            continue;
        }
        const title = r.kind === 'direct' ? r.title : await discoverTitle(r);
        // 括号保留字面量（curl 验证 %28%29 编码形式反而 404），只处理空格
        const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${title.replace(/ /g, '_').replace(/'/g, '%27')}?width=480`;
        const res = await fetch(url, { redirect: 'follow', headers: UA });
        if (!res.ok) throw new Error(`download ${title}: HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1500) throw new Error(`download ${title}: too small`);
        const file = title.replace(/'/g, '-').replace(/\s+/g, '_').replace(/[()]/g, '');
        await writeFile(join(IMGDIR, file), buf);
        mapping.push([r.match, file]);
        console.log(`DOWNLOAD ${r.match} -> img/${file} (${(buf.length / 1024).toFixed(0)}KB)`);
    } catch (e) { console.log(`ERR ${r.match}: ${e.message}`); }
}
if (mapping.length !== REPLACES.length) { console.log('incomplete — JSON not rewritten'); process.exit(1); }

for (const f of DATA) {
    let txt = jsonTexts[f];
    let n = 0;
    for (const [dead, file] of mapping) {
        const re = new RegExp(`https?://[^"]*${dead.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^"]*`, 'g');
        txt = txt.replace(re, () => { n++; return `img/${file}`; });
    }
    await writeFile(f, txt);
    console.log(`${f}: rewrote ${n} dead refs`);
}
for (const f of DATA) {
    const left = (await readFile(f, 'utf8')).match(/https?:\/\/[^"\\]+/g) || [];
    if (left.length) console.log(`WARN ${f} still external:`, left.slice(0, 5));
}
console.log('DONE');
