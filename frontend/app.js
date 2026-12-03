import {chartCoordinates, interpolateCoordinates, transitionValue, reducedMotion} from './motion.js';
let current, range = 90, requestId = 0;
const $ = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const trend = n => n >= 0 ? 'positive' : 'negative';
const marketColor = n => getComputedStyle(document.body).getPropertyValue(n >= 0 ? '--market-up' : '--market-down').trim();
let lastSymbol = 'NVDA', toastTimer;
function setState(state) {
  $('error-panel').hidden = state !== 'error';
  $('quote-content').hidden = false;
  $('quote-content').setAttribute('aria-busy', String(state === 'loading'));
}
function normalize(symbol) {
  const value = symbol.trim().toUpperCase();
  const match = value.match(/^(\d{6})\.(SH|SZ)$|^(\d{4})\.HK$/);
  return match ? match[1] || match[3] : value;
}
async function get(path, signal) {
  const response = await fetch(path, {signal});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '查询失败，请稍后重试');
  return data;
}
function points(values, width, height, padding = 10) {
  const min = Math.min(...values), span = Math.max(...values) - min || 1;
  return values.map((v, i) => `${padding + i / Math.max(1, values.length - 1) * (width - 2 * padding)},${height - padding - (v - min) / span * (height - 2 * padding)}`).join(' ');
}
let chartFrame, displayedCoordinates;
function drawChart() {
  const history = current.history.slice(-range), values = history.map(p => p.close);
  const target = chartCoordinates(values);
  const color = marketColor(values.at(-1) - values[0]);
  if (!$('chart').querySelector('polyline')) {
    $('chart').innerHTML = `<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-opacity=".22"/><stop offset="1" stop-opacity="0"/></linearGradient></defs>${[25,90,155,220].map(y => `<line x1="0" y1="${y}" x2="800" y2="${y}" stroke="#263140" stroke-dasharray="4 5"/>`).join('')}<polygon fill="url(#fade)"/><polyline fill="none" stroke-width="2.5" stroke-linejoin="round"/>`;
  }
  const chart = $('chart'), line = chart.querySelector('polyline'), area = chart.querySelector('polygon');
  line.style.stroke = color;
  chart.querySelectorAll('stop').forEach(stop => {stop.style.stopColor = color;});
  cancelAnimationFrame(chartFrame);
  const from = displayedCoordinates || target;
  const started = performance.now();
  function frame(now) {
    const progress = reducedMotion.matches ? 1 : Math.min(1, (now - started) / 560);
    displayedCoordinates = interpolateCoordinates(from, target, 1 - (1 - progress) ** 3);
    const coordinates = displayedCoordinates.map(p => p.join(',')).join(' ');
    line.setAttribute('points', coordinates);
    area.setAttribute('points', `18,260 ${coordinates} 782,260`);
    if (progress < 1) chartFrame = requestAnimationFrame(frame);
  }
  if (!displayedCoordinates) displayedCoordinates = target;
  frame(started);
  transitionValue($('chart-label'), `区间 ${number(Math.min(...values))} – ${number(Math.max(...values))}`);
  const dates = [history[0], history[Math.floor(history.length / 2)], history.at(-1)];
  if (!$('chart-dates').children.length) dates.forEach(() => $('chart-dates').append(document.createElement('span')));
  dates.forEach((p, i) => transitionValue($('chart-dates').children[i], p.date));
}
function render(q) {
  current = q;
  transitionValue($('ticker'), q.symbol);
  transitionValue($('exchange'), q.exchange);
  transitionValue($('company'), `${q.name} · ${q.localName}`);
  transitionValue($('price'), number(q.price), 'number');
  transitionValue($('currency'), q.currency);
  transitionValue($('ohlc'), `开盘 ${number(q.open)} · 最高 ${number(q.high)} · 最低 ${number(q.low)}`);
  document.querySelectorAll('.quick button').forEach(button => button.classList.toggle('active', normalize(button.dataset.symbol) === q.symbol));
  transitionValue($('change'), `${q.change >= 0 ? '+' : ''}${number(q.change)} (${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%)`, 'number');
  $('change').className = trend(q.change);
  const metrics = [['开盘价', number(q.open)], ['最高价', number(q.high)], ['最低价', number(q.low)], ['昨收价', number(q.previousClose)], ['成交量', q.volume], ['计价货币', q.currency]];
  if (!$('metrics').children.length) metrics.forEach(([label]) => {const div = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; div.append(dt, dd); $('metrics').append(div);});
  metrics.forEach(([, value], i) => transitionValue($('metrics').children[i].querySelector('dd'), value, i === 5 ? 'text' : 'number'));
  document.querySelectorAll('tr[data-symbol]').forEach(row => row.classList.toggle('active', row.dataset.symbol === q.symbol));
  drawChart();
}
async function search(symbol) {
  const id = ++requestId;
  lastSymbol = symbol;
  setState('loading');
  const started = performance.now();
  $('message').textContent = '';
  $('submit').disabled = true;
  try {
    const q = await get(`/api/quote?symbol=${encodeURIComponent(normalize(symbol))}`, AbortSignal.timeout(8000));
    if (id !== requestId) return;
    render(q); $('message').textContent = ''; $('symbol').value = q.symbol;
    setState('ready');
    $('connection').textContent = `● API ${Math.round(performance.now() - started)}ms`;
    $('connection').className = 'connected';
  } catch (error) {
    if (id === requestId) {
      $('error-detail').textContent = error.name === 'TimeoutError' ? '请求超时，请重试' : error.message === 'Failed to fetch' ? '无法连接后端，请确认服务已启动' : error.message;
      $('message').textContent = '';
      $('connection').textContent = '本次查询失败';
      $('connection').className = '';
      setState('error');
    }
  } finally {if (id === requestId) { $('submit').disabled = false; $('submit').textContent = '查询行情'; }}
}
$('search').addEventListener('submit', e => {e.preventDefault(); search($('symbol').value);});
document.addEventListener('click', e => {const button = e.target.closest('button[data-symbol]'); if (button) search(button.dataset.symbol);});
$('ranges').addEventListener('click', e => {const button = e.target.closest('[data-range]'); if (!button || !current) return; range = Number(button.dataset.range); $('ranges').querySelectorAll('button').forEach(el => {el.classList.toggle('selected', el === button); el.setAttribute('aria-pressed', String(el === button));}); drawChart();});
$('retry').addEventListener('click', () => search(lastSymbol));
$('market-mode').addEventListener('click', () => {
  const cn = document.body.dataset.marketMode !== 'cn';
  document.body.dataset.marketMode = cn ? 'cn' : 'us';
  $('market-mode').textContent = cn ? 'A股红涨' : '美股绿涨';
  $('market-mode').setAttribute('aria-pressed', String(cn));
  if (current) drawChart();
  $('toast').textContent = cn ? '已切换为红涨绿跌' : '已切换为绿涨红跌';
  $('toast').hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2400);
});
reducedMotion.addEventListener('change', () => {if (current) { render(current); }});
document.addEventListener('keydown', e => {if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('symbol').focus(); $('symbol').select(); }});
async function init() {
  try {
    const {stocks} = await get('/api/stocks', AbortSignal.timeout(8000));
    $('stocks').innerHTML = stocks.map(q => `<tr data-symbol="${q.symbol}"><td><button class="stock-button" data-symbol="${q.symbol}">${q.localName}<span>${q.symbol} · ${q.name}</span></button></td><td>${q.exchange}</td><td>${number(q.price)} <small>${q.currency}</small></td><td class="${trend(q.changePercent)}">${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%</td><td><svg class="spark" viewBox="0 0 90 28" aria-hidden="true"><polyline points="${points(q.history.slice(-30).map(p => p.close),90,28,2)}" fill="none" stroke="${q.changePercent >= 0 ? '#5bdfb1' : '#ff8494'}" stroke-width="1.5"/></svg></td></tr>`).join('');
    document.querySelectorAll('.spark').forEach(svg => { const line = svg.querySelector('polyline'); svg.classList.add(line.getAttribute('stroke') === '#5bdfb1' ? 'positive' : 'negative'); line.setAttribute('stroke', 'currentColor'); });
  } catch { $('watch-message').textContent = '市场速览加载失败，请刷新重试'; }
  await search('NVDA');
}
init();
