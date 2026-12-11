import http from 'node:http';
import { readFile } from 'node:fs/promises';

const ref = process.env.INFINITY_GYM_STAGING_PROJECT_REF?.trim() ?? '';
const url = process.env.INFINITY_GYM_STAGING_SUPABASE_URL?.trim().replace(/\/$/, '') ?? '';
const key = process.env.INFINITY_GYM_STAGING_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
const sourceRefs = new Set(['wwdhvoxpsziumwcazjup', 'gfomkcmoobtuewhqfazg']);
const configured = Boolean(ref || url || key);
if (configured && (!/^[a-z0-9]{20}$/.test(ref) || sourceRefs.has(ref) ||
    url !== `https://${ref}.supabase.co` || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))) {
    throw new Error('InfinityGym staging configuration is invalid.');
}
const assets = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/panel.mjs': ['panel.mjs', 'text/javascript; charset=utf-8'],
    '/panel.css': ['panel.css', 'text/css; charset=utf-8'],
};
http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', `default-src 'self'; connect-src 'self' ${url}; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`);
    if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' }).end();
        return;
    }
    if (request.url === '/config.json') {
        response.writeHead(200, { 'Content-Type': 'application/json' })
            .end(JSON.stringify({ configured, url, key }));
        return;
    }
    const asset = Object.hasOwn(assets, request.url) && assets[request.url];
    if (!asset) {
        response.writeHead(404).end();
        return;
    }
    try {
        const content = await readFile(new URL(asset[0], import.meta.url));
        response.writeHead(200, { 'Content-Type': asset[1] }).end(content);
    } catch {
        response.writeHead(500).end();
    }
}).listen(Number(process.env.PORT ?? 4173), '127.0.0.1');
