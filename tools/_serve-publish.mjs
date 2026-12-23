// tools/_serve-publish.mjs — 极简静态服务器，托管 dotnet publish 产物（PWA/SW 本地验证用）
// 用法: node tools/_serve-publish.mjs [dir] [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize } from 'node:path';

const ROOT = normalize(process.argv[2] || 'bin/Release/net11.0/publish/wwwroot');
const PORT = Number(process.argv[3] || 8123);
const MIME = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.wasm': 'application/wasm', '.dat': 'application/octet-stream',
    '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
    '.map': 'application/json', '.pdb': 'application/octet-stream', '.br': 'application/octet-stream', '.gz': 'application/gzip',
};
createServer(async (req, res) => {
    try {
        let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        if (p === '/') p = '/index.html';
        const file = join(ROOT, p);
        const s = await stat(file);
        if (s.isDirectory()) throw new Error('dir');
        // SPA fallback（Gateway 等价物）：无扩展名的非资源路径回 index.html
        res.setHeader('content-type', MIME[file.slice(file.lastIndexOf('.'))] || 'application/octet-stream');
        res.setHeader('cache-control', 'no-cache');
        res.end(await readFile(file));
    } catch {
        res.statusCode = 404;
        res.setHeader('content-type', 'text/html');
        try { res.end(await readFile(join(ROOT, 'index.html'))); } catch { res.end('404'); }
    }
}).listen(PORT, '127.0.0.1', () => console.log(`serving ${ROOT} on http://127.0.0.1:${PORT}/`));
