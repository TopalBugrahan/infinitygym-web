import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ref = process.env.INFINITY_GYM_STAGING_PROJECT_REF?.trim() ?? '';
const url = process.env.INFINITY_GYM_STAGING_SUPABASE_URL?.trim().replace(/\/$/, '') ?? '';
const key = process.env.INFINITY_GYM_STAGING_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
const sourceRefs = new Set(['wwdhvoxpsziumwcazjup', 'gfomkcmoobtuewhqfazg']);
const environment = process.env.INFINITY_GYM_ENVIRONMENT?.trim() || 'local';
const configured = Boolean(ref || url || key);
if (configured && (!/^[a-z0-9]{20}$/.test(ref) || sourceRefs.has(ref) ||
    url !== `https://${ref}.supabase.co` || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))) {
    throw new Error('InfinityGym staging configuration is invalid.');
}
const root = path.dirname(fileURLToPath(import.meta.url));
// Only these extensions are ever served; everything else (markdown, dotfiles, docs, ...) is a 404.
const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
};
// Files that live in the repo but must not be served by the dev server.
const hidden = new Set(['server.mjs', 'package.json', 'package-lock.json']);

/** Maps a request URL to an absolute file path inside `root`, or null when it is not allowed. */
function requestPath(rawUrl) {
    try {
        return decodeURIComponent(new URL(rawUrl, 'http://localhost').pathname);
    } catch {
        return null;
    }
}

function resolveAsset(rawPath) {
    let pathname = rawPath;
    if (pathname === null) return null;
    if (pathname.includes('\\') || pathname.includes('\0')) return null;
    if (pathname === '/') pathname = '/index.html';
    const file = path.resolve(root, '.' + pathname);
    const relative = path.relative(root, file);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
    const parts = relative.split(path.sep);
    // No dotfiles/dot-directories (.git, .github, .serena), no docs, no node_modules.
    if (parts.some(part => part.startsWith('.')) || ['docs', 'node_modules'].includes(parts[0])) return null;
    if (hidden.has(relative)) return null;
    const type = types[path.extname(file).toLowerCase()];
    return type ? { file, relative, type } : null;
}
http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', `default-src 'self'; connect-src 'self' ${url}; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`);
    if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' }).end();
        return;
    }
    const pathname = requestPath(request.url);
    if (pathname === '/config.json') {
        response.writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify({ configured, environment, url, key }));
        return;
    }
    if (pathname === '/version.json') {
        // On GitHub Pages the workflow writes the commit id; locally the version never changes.
        response.writeHead(200, { 'Content-Type': types['.json'] }).end(JSON.stringify({ version: 'dev' }));
        return;
    }
    const asset = resolveAsset(pathname);
    if (!asset) {
        response.writeHead(404).end();
        return;
    }
    try {
        let content = await readFile(asset.file);
        if (asset.relative === 'index.html') content = content.toString().replaceAll('__SUPABASE_ORIGIN__', url);
        response.writeHead(200, { 'Content-Type': asset.type }).end(content);
    } catch (error) {
        response.writeHead(error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 500).end();
    }
}).listen(Number(process.env.PORT ?? 4173), '127.0.0.1');
