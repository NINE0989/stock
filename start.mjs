import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createApiServer} from './backend/server.mjs';
const port = Number(process.env.PORT || 3000);
const apiPort = Number(process.env.API_PORT || 3001);
const api = createApiServer();
const assets = {'/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/motion.js': ['motion.js', 'text/javascript'], '/style.css': ['style.css', 'text/css']};
const web = http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) {
    const proxy = http.request({hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method}, upstream => {res.writeHead(upstream.statusCode, upstream.headers); upstream.pipe(res);});
    proxy.on('error', () => {res.writeHead(502, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: '后端暂不可用'}));});
    req.pipe(proxy); return;
  }
  const asset = assets[new URL(req.url, 'http://localhost').pathname];
  if (!asset) { res.writeHead(404); res.end('Not found'); return; }
  try { const body = await readFile(fileURLToPath(new URL('./frontend/' + asset[0], import.meta.url))); res.writeHead(200, {'Content-Type': asset[1] + '; charset=utf-8'}); res.end(body); }
  catch {res.writeHead(500); res.end('Unable to load asset');}
});
for (const server of [api, web]) server.on('error', error => {console.error(error.message); api.close(); web.close(); process.exitCode = 1;});
api.listen(apiPort, '127.0.0.1', () => web.listen(port, '0.0.0.0', () => console.log(`Stock Observatory: http://localhost:${port}\nBackend: http://127.0.0.1:${apiPort}`)));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {web.close(); api.close();});
