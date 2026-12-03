import http from 'node:http';
const stocks = {
  AAPL: ['Apple Inc.', '苹果', 'NASDAQ', 'USD', 237.49, 1.26],
  MSFT: ['Microsoft Corporation', '微软', 'NASDAQ', 'USD', 428.76, -0.48],
  NVDA: ['NVIDIA Corporation', '英伟达', 'NASDAQ', 'USD', 142.87, 2.34],
  TSLA: ['Tesla, Inc.', '特斯拉', 'NASDAQ', 'USD', 352.56, -1.12],
  '600519': ['Kweichow Moutai', '贵州茅台', 'SSE', 'CNY', 1528.88, 0.72],
  '000001': ['Ping An Bank', '平安银行', 'SZSE', 'CNY', 11.82, -0.34],
  '0700': ['Tencent Holdings', '腾讯控股', 'HKEX', 'HKD', 418.60, 1.58]
};
export function quote(symbol) {
  const s = stocks[symbol];
  if (!s) return null;
  const [name, localName, exchange, currency, price, changePercent] = s;
  const previousClose = price / (1 + changePercent / 100);
  let seed = [...symbol].reduce((a, c) => a + c.charCodeAt(0), 0);
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const history = Array.from({length: 90}, (_, i) => ({
    date: new Date(Date.UTC(2026, 8, 5 + i)).toISOString().slice(0, 10),
    close: +(price * (0.86 + i / 89 * 0.14 + Math.sin(i * .25) * .025 + (random() - .5) * .025)).toFixed(2)
  }));
  history.at(-1).close = price;
  return {symbol, name, localName, exchange, currency, price, changePercent,
    change: +(price - previousClose).toFixed(2), previousClose: +previousClose.toFixed(2),
    open: +(previousClose * 1.002).toFixed(2), high: +(Math.max(price, previousClose) * 1.012).toFixed(2),
    low: +(Math.min(price, previousClose) * .991).toFixed(2), volume: '48.62M',
    source: 'mock', asOf: '2026-12-03T08:00:00.000Z', history};
}
export function createApiServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (status, data) => { res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}); res.end(JSON.stringify(data)); };
    if (req.method !== 'GET') return send(405, {error: '仅支持 GET 请求'});
    if (url.pathname === '/api/health') return send(200, {status: 'ok', source: 'mock'});
    if (url.pathname === '/api/stocks') return send(200, {stocks: Object.keys(stocks).map(quote)});
    if (url.pathname === '/api/quote') {
      const symbol = (url.searchParams.get('symbol') || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{1,10}$/.test(symbol)) return send(400, {error: '请输入有效股票代码，例如 AAPL 或 600519'});
      const data = quote(symbol);
      return data ? send(200, data) : send(404, {error: '暂无该股票的模拟数据，请选择下方支持的代码'});
    }
    send(404, {error: '接口不存在'});
  });
}
