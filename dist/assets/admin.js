(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const postData = $('admin-post-data');
  const posts = postData ? JSON.parse(postData.textContent) : [];
  const demo = {
    overview: { online: 0, visits: 64, views: 2, change: 12.5 },
    stats: [
      ['▧', '页面', 0], ['▦', '分类', 4], ['▱', '总评论', 0], ['◷', '未审核', 0], ['▤', '文章', posts.length], ['↗', '访问量', 1418],
      ['✳', 'AI 请求', 0], ['◷', '昨日评论', 0], ['◉', '今日浏览', 2], ['▣', '媒体资源', 0], ['♡', '点赞', 0], ['♙', '用户', 1]
    ],
    categories: posts.reduce((acc, post) => { for (const tag of post.tags || []) acc[tag] = (acc[tag] || 0) + 1; return acc; }, {}),
    trend: { visits: [18, 24, 21, 33, 29, 42, 64], views: [25, 32, 29, 39, 36, 48, 52] }
  };
  let current = demo;
  let categoryHidden = new Set();
  let toastTimer;
  function toast(message) { const el = $('admin-toast'); el.textContent = message; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('visible'), 2600); }
  function num(value) { return Number(value || 0).toLocaleString('zh-CN'); }
  function setText(id, value) { const el = $(id); if (el) el.textContent = value; }
  function renderStats(stats) {
    const grid = $('admin-stat-grid');
    grid.replaceChildren();
    for (const item of stats) {
      const [icon, label, value] = item;
      const card = document.createElement('div'); card.className = 'admin-stat';
      const iconEl = document.createElement('span'); iconEl.className = 'admin-stat-icon'; iconEl.setAttribute('aria-hidden', 'true'); iconEl.textContent = icon;
      const labelEl = document.createElement('span'); labelEl.className = 'admin-stat-label'; labelEl.textContent = label;
      const valueEl = document.createElement('strong'); valueEl.className = 'admin-stat-value'; valueEl.textContent = num(value);
      card.append(iconEl, labelEl, valueEl); grid.append(card);
    }
  }
  function makeLine(values, width, height, padding, maxValue) {
    const step = (width - padding.left - padding.right) / Math.max(1, values.length - 1);
    return values.map((value, i) => ({ x: padding.left + i * step, y: height - padding.bottom - (value / maxValue) * (height - padding.top - padding.bottom), value }));
  }
  function renderTrend() {
    const svg = $('trend-chart');
    const range = Number($('trend-range').value);
    const take = range === 30 ? Math.max(1, Math.ceil(current.trend.visits.length / 30)) : 1;
    const visitSource = current.trend.visits.filter((_, i) => i % take === 0).slice(-range);
    const viewSource = current.trend.views.filter((_, i) => i % take === 0).slice(-range);
    const visits = visitSource.length > 1 ? visitSource : [0, ...visitSource];
    const views = viewSource.length > 1 ? viewSource : [0, ...viewSource];
    const width = 640, height = 220, pad = { left: 34, right: 12, top: 16, bottom: 24 };
    const max = Math.max(10, ...visits, ...views) * 1.18;
    const a = makeLine(visits, width, height, pad, max), b = makeLine(views, width, height, pad, max);
    const path = points => points.map((p, i) => `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const area = `${path(a)} L ${a[a.length - 1].x} ${height - pad.bottom} L ${a[0].x} ${height - pad.bottom} Z`;
    const lines = [0, 1, 2, 3].map(i => { const y = pad.top + i * (height - pad.top - pad.bottom) / 3; return `<line class="chart-grid-line" x1="${pad.left}" y1="${y}" x2="${width-pad.right}" y2="${y}"/><text class="chart-axis-label" x="2" y="${y+3}">${Math.round(max * (1 - i/3))}</text>`; }).join('');
    const points = (list, type, label) => list.map((p, i) => `<circle class="trend-point ${type}" tabindex="0" role="img" aria-label="${label} ${i+1}: ${p.value}" data-index="${i}" data-type="${type}" data-value="${p.value}" cx="${p.x}" cy="${p.y}" r="3.5"/>`).join('');
    const defs = '<defs><linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7198e8"/><stop offset="1" stop-color="#7198e8" stop-opacity="0"/></linearGradient></defs>';
    svg.innerHTML = `${defs}${lines}<path class="trend-area" d="${area}"/><path class="trend-line" d="${path(a)}"/><path class="trend-line views" d="${path(b)}"/>${points(a,'visit','访问量')}${points(b,'view','浏览量')}`;
    setText('trend-start', range === 7 ? '7 天前' : '30 天前'); setText('trend-end', '今天');
    svg.querySelectorAll('.trend-point').forEach(point => {
      const show = event => {
        const box = svg.getBoundingClientRect(); const tooltip = $('chart-tooltip');
        const x = Number(point.getAttribute('cx')) / width * box.width;
        const y = Number(point.getAttribute('cy')) / height * box.height;
        tooltip.innerHTML = `${point.dataset.type === 'visit' ? '访问量' : '浏览量'} · 第 ${Number(point.dataset.index)+1} 天<br><strong>${num(point.dataset.value)}</strong>`;
        tooltip.hidden = false; tooltip.style.left = `${Math.max(3, Math.min(box.width - 115, x + 7))}px`; tooltip.style.top = `${Math.max(0, y - 43)}px`;
      };
      point.addEventListener('mouseenter', show); point.addEventListener('focus', show);
      point.addEventListener('mouseleave', () => $('chart-tooltip').hidden = true); point.addEventListener('blur', () => $('chart-tooltip').hidden = true);
    });
  }
  const palette = ['#7b9ee8','#8cc8b0','#e5bd78','#b4a1dd','#8db8c9','#d89797','#b2b9c3','#d5a77e'];
  function renderCategories() {
    const entries = Object.entries(current.categories || {}).filter(([, value]) => Number(value) > 0);
    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    setText('category-total', `${num(total)} 篇`); setText('donut-count', num(total));
    const donut = $('donut-chart'), legend = $('category-legend'); legend.replaceChildren();
    if (!total) { donut.style.background = '#f0f1f2'; donut.setAttribute('aria-label', '暂无文章分类数据'); const empty = document.createElement('p'); empty.className = 'category-empty'; empty.textContent = '暂无分类数据'; legend.append(empty); return; }
    let cursor = 0;
    const segments = entries.map(([name, count], i) => {
      const start = cursor; cursor += count / total * 100;
      return `${palette[i % palette.length]} ${start}% ${cursor}%`;
    });
    donut.style.background = `conic-gradient(${segments.join(',')})`;
    entries.forEach(([name, count], i) => {
      const button = document.createElement('button'); button.type = 'button'; button.classList.toggle('inactive', categoryHidden.has(name));
      const swatch = document.createElement('i'); swatch.style.background = palette[i % palette.length];
      const label = document.createElement('span'); label.textContent = name;
      const value = document.createElement('strong'); value.textContent = `${Math.round(count / total * 100)}%`;
      button.append(swatch, label, value);
      button.addEventListener('click', () => { if (categoryHidden.has(name)) categoryHidden.delete(name); else categoryHidden.add(name); renderCategories(); });
      legend.append(button);
    });
  }
  function render(data, source) {
    current = data;
    setText('metric-online', num(data.overview?.online)); setText('metric-visits', num(data.overview?.visits)); setText('metric-views', num(data.overview?.views));
    renderStats(data.stats || []); renderTrend(); renderCategories();
    const notice = $('admin-demo-notice');
    if (source === 'api') { notice.hidden = true; document.querySelector('.admin-live-badge').lastChild.textContent = ' 实时接口'; setText('stats-period-label', '实时接口'); }
    else { notice.hidden = localStorage.getItem('canvas-admin-demo-dismissed') === '1'; document.querySelector('.admin-live-badge').lastChild.textContent = ' 演示数据'; setText('stats-period-label', '最近 7 天 · 演示'); }
  }
  const demoData = () => ({ ...demo, overview: { ...demo.overview }, stats: demo.stats.map(item => [...item]), categories: { ...demo.categories }, trend: { visits: [...demo.trend.visits], views: [...demo.trend.views] } });
  async function refresh() {
    const button = $('admin-refresh'); button.classList.add('loading'); button.disabled = true;
    try {
      const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 5000);
      let response;
      try { response = await fetch(`/api/admin/stats?range=${$('trend-range').value}`, { headers: { Accept: 'application/json' }, signal: controller.signal, cache: 'no-store' }); }
      finally { clearTimeout(timeout); }
      if (!response.ok) throw new Error(response.status === 404 ? '尚未配置统计接口，已显示演示数据。' : `统计接口返回 ${response.status}`);
      const payload = await response.json();
      if (!payload || !payload.overview || !Array.isArray(payload.stats) || !payload.trend) throw new Error('统计接口数据格式不正确，已显示演示数据。');
      render(payload, 'api'); toast('统计数据已更新');
    } catch (error) {
      render(demoData(), 'demo');
      if (error.name === 'AbortError') toast('统计接口超时，已切换到演示数据');
      else if (!String(error.message).includes('尚未配置')) toast(`${error.message || '统计接口暂不可用'}；当前展示演示数据`);
      else toast('统计接口尚未配置，当前展示演示数据');
    } finally {
      button.classList.remove('loading'); button.disabled = false;
      setText('admin-updated', `更新于 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`);
    }
  }
  const sidebar = $('admin-sidebar'), backdrop = $('admin-backdrop');
  function closeMobileNav() { sidebar.classList.remove('admin-mobile-open'); backdrop.hidden = true; }
  $('admin-collapse').addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('admin-sidebar-collapsed');
    try { localStorage.setItem('canvas-admin-sidebar-collapsed', collapsed ? '1' : '0'); } catch (_) {}
    $('admin-collapse').setAttribute('aria-label', collapsed ? '展开侧边栏' : '折叠侧边栏');
  });
  if (localStorage.getItem('canvas-admin-sidebar-collapsed') === '1' && matchMedia('(min-width: 761px)').matches) document.body.classList.add('admin-sidebar-collapsed');
  $('admin-mobile-menu').addEventListener('click', () => { sidebar.classList.add('admin-mobile-open'); backdrop.hidden = false; });
  backdrop.addEventListener('click', closeMobileNav);
  document.querySelectorAll('[data-module]').forEach(button => button.addEventListener('click', event => { event.preventDefault(); toast(`${button.dataset.module}管理模块暂未接入`); closeMobileNav(); }));
  $('admin-refresh').addEventListener('click', refresh);
  $('trend-range').addEventListener('change', () => { setText('stats-period-label', `最近 ${$('trend-range').value} 天${current === demo ? ' · 演示' : ''}`); renderTrend(); if (current !== demo) refresh(); });
  $('dismiss-demo').addEventListener('click', () => { $('admin-demo-notice').hidden = true; try { localStorage.setItem('canvas-admin-demo-dismissed', '1'); } catch (_) {} });
  window.addEventListener('resize', () => { if (innerWidth > 760) closeMobileNav(); });
  render(demoData(), 'demo'); refresh();
})();
