import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import {once} from 'node:events';
async function freePort() {
  const server = net.createServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port;
}
test('前端 → 代理 → 后端端到端通信', async t => {
  const port = await freePort(), apiPort = await freePort();
  const child = spawn(process.execPath, ['start.mjs'], {cwd: new URL('../', import.meta.url), env: {...process.env, PORT: String(port), API_PORT: String(apiPort)}, stdio: ['ignore', 'pipe', 'pipe']});
  t.after(async () => { const ended = once(child, 'exit'); child.kill(); await ended; });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('启动超时')), 10000);
    child.stdout.on('data', chunk => {if (chunk.toString().includes('Stock Observatory')) {clearTimeout(timeout); resolve();}});
    child.on('error', reject);
    child.once('exit', code => {clearTimeout(timeout); reject(new Error(`提前退出 ${code}`));});
  });
  const base = `http://127.0.0.1:${port}`;
  await t.test('页面和静态文件可访问', async () => {
    for (const path of ['/', '/style.css', '/app.js', '/motion.js']) {const response = await fetch(base + path); assert.equal(response.status, 200); assert.ok((await response.text()).length > 100);}
    assert.equal((await fetch(base + '/missing')).status, 404);
  });
  await t.test('代理健康检查与直接后端一致', async () => {
    const proxy = await (await fetch(base + '/api/health')).json();
    const direct = await (await fetch(`http://127.0.0.1:${apiPort}/api/health`)).json();
    assert.deepEqual(proxy, direct); assert.equal(proxy.status, 'ok');
  });
  await t.test('查询小写、美股、A 股及前导零代码', async () => {
    for (const symbol of ['aapl', 'NVDA', '600519', '000001', '0700']) {
      const response = await fetch(base + '/api/quote?symbol=' + symbol);
      assert.equal(response.status, 200); const q = await response.json();
      assert.equal(q.symbol, symbol.toUpperCase()); assert.equal(q.source, 'mock');
      assert.equal(q.history.length, 90); assert.equal(q.history.at(-1).close, q.price);
      assert.ok(q.low <= q.price && q.high >= q.price);
    }
  });
  await t.test('空值、非法代码、未知代码及请求方法', async () => {
    for (const [path, status] of [['/api/quote',400], ['/api/quote?symbol=%3Cscript%3E',400], ['/api/quote?symbol=UNKNOWN',404], ['/api/missing',404]]) {
      const res = await fetch(base + path); assert.equal(res.status,status); assert.equal(typeof (await res.json()).error,'string');
    }
    assert.equal((await fetch(base + '/api/quote?symbol=AAPL', {method:'POST'})).status,405);
    const {stocks} = await (await fetch(base + '/api/stocks')).json(); assert.equal(stocks.length,7);
  });
});
