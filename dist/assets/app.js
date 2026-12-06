(function () {
  'use strict';
  const dataEl = document.getElementById('canvas-data');
  if (!dataEl) return;
  const data = JSON.parse(dataEl.textContent);
  const canvas = document.getElementById('canvas');
  const world = document.getElementById('world');
  const svg = document.getElementById('edges');
  const prompt = document.getElementById('prompt-input');
  const detail = document.getElementById('detail-panel');
  const detailContent = document.getElementById('detail-content');
  const overlay = document.getElementById('overlay');
  const drawer = document.getElementById('drawer');
  const skillPanel = document.getElementById('skills-panel');
  const panelBackdrop = document.getElementById('panel-backdrop');
  const toast = document.getElementById('toast');
  const zoomLabel = document.getElementById('zoom-label');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STORAGE = { read: 'canvas-read-v1', intro: 'canvas-intro-v1', positions: 'canvas-positions-v1' };
  let read = safeParse(localStorage.getItem(STORAGE.read), []);
  let savedPositions = safeParse(localStorage.getItem(STORAGE.positions), {});
  let scale = 1, tx = 0, ty = 0, activeNode = null, mode = 0, activePointers = new Map(), pinchStart = null, drag = null, toastTimer;
  const modes = ['问答', '对照', '路径'];
  const nodeById = new Map(data.nodes.map(node => [node.id, node]));
  const postsById = new Map(data.posts.map(post => [post.id, post]));
  const postNodes = data.nodes.filter(node => node.type === 'post');
  const tagNodes = data.nodes.filter(node => node.type === 'tag');
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  function safeParse(value, fallback) { try { return value ? JSON.parse(value) : fallback; } catch (_) { return fallback; } }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
  function announce(message) { toast.textContent = message; toast.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600); }

  function renderNodes() {
    world.innerHTML = '';
    for (const node of data.nodes) {
      if (savedPositions[node.id]) { node.x = savedPositions[node.id].x; node.y = savedPositions[node.id].y; }
      const el = document.createElement('div');
      el.className = node.type === 'tag' ? 'canvas-node tag-node' : 'canvas-node article-node';
      el.dataset.nodeId = node.id;
      el.style.left = `${node.x}px`; el.style.top = `${node.y}px`;
      if (node.type === 'tag') {
        el.innerHTML = `<span class="tag-spark">✳</span><strong>${escapeHtml(node.label)}</strong><span class="tag-count">${node.count}</span>`;
        el.addEventListener('click', () => filterTag(node.label));
      } else {
        const isRead = read.includes(node.id.replace('post:', ''));
        el.innerHTML = `<button class="node-open" aria-label="打开 ${escapeHtml(node.title)}"><span class="node-topline"><span class="node-kind">ARTICLE</span><span class="read-dot ${isRead ? 'is-read' : ''}" title="${isRead ? '已读' : '未读'}"></span></span><strong class="node-title">${escapeHtml(node.title)}</strong><span class="node-summary">${escapeHtml(node.summary)}</span><span class="node-foot"><time>${escapeHtml(node.date)}</time><span>${node.minutes} 分钟阅读</span></span></button>`;
        el.querySelector('.node-open').addEventListener('click', () => openPost(node));
      }
      el.addEventListener('pointerdown', event => beginNodeDrag(event, node, el));
      world.appendChild(el);
    }
    drawEdges();
    document.getElementById('empty-state').hidden = postNodes.length > 0;
  }
  function nodeSize(node) { return node.type === 'tag' ? { w: 154, h: 44 } : { w: 270, h: 176 }; }
  function drawEdges() {
    if (!canvas) return;
    const width = Math.max(canvas.clientWidth, 1200), height = Math.max(canvas.clientHeight, 1000);
    svg.setAttribute('width', width); svg.setAttribute('height', height); svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.innerHTML = data.edges.map(edge => {
      const a = nodeById.get(edge.from), b = nodeById.get(edge.to); if (!a || !b) return '';
      const as = nodeSize(a), bs = nodeSize(b);
      const x1 = a.x + as.w / 2, y1 = a.y + as.h, x2 = b.x + bs.w / 2, y2 = b.y;
      const mid = y1 + (y2 - y1) * .52;
      const related = activeNode && (activeNode === edge.from || activeNode === edge.to);
      return `<path class="edge ${related ? 'edge-active' : ''}" data-from="${escapeHtml(edge.from)}" data-to="${escapeHtml(edge.to)}" d="M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}"/>`;
    }).join('');
  }
  function applyTransform() { world.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; svg.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; zoomLabel.textContent = `${Math.round(scale * 100)}%⌄`; }
  function fitCanvas() {
    if (!canvas || !postNodes.length) { scale = 1; tx = 0; ty = 0; applyTransform(); return; }
    const xs = data.nodes.map(n => n.x), ys = data.nodes.map(n => n.y);
    const minX = Math.min(...xs), maxX = Math.max(...data.nodes.map(n => n.x + nodeSize(n).w));
    const minY = Math.min(...ys), maxY = Math.max(...data.nodes.map(n => n.y + nodeSize(n).h));
    const usableH = Math.max(180, canvas.clientHeight - (window.innerWidth < 700 ? 260 : 170));
    scale = clamp(Math.min((canvas.clientWidth - 80) / Math.max(1, maxX - minX), usableH / Math.max(1, maxY - minY), 1.15), .3, 2.5);
    tx = (canvas.clientWidth - (maxX - minX) * scale) / 2 - minX * scale;
    ty = Math.max(36, (usableH - (maxY - minY) * scale) / 2) - minY * scale;
    applyTransform();
  }
  function centerNode(node) {
    const size = nodeSize(node); const rect = canvas.getBoundingClientRect();
    tx = rect.width / 2 - (node.x + size.w / 2) * scale;
    ty = (rect.height - 110) / 2 - (node.y + size.h / 2) * scale;
    applyTransform();
  }
  function zoomAt(clientX, clientY, factor) {
    const rect = canvas.getBoundingClientRect(); const x = clientX - rect.left, y = clientY - rect.top;
    const next = clamp(scale * factor, .3, 2.5); const ratio = next / scale;
    tx = x - (x - tx) * ratio; ty = y - (y - ty) * ratio; scale = next; applyTransform();
  }
  function beginNodeDrag(event, node, el) {
    if (event.button !== undefined && event.button !== 0) return;
    event.stopPropagation();
    drag = { kind: 'node', node, el, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: node.x, originY: node.y, moved: false };
    el.setPointerCapture?.(event.pointerId);
  }
  canvas.addEventListener('pointerdown', event => {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size === 2) {
      const pts = [...activePointers.values()]; pinchStart = { distance: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), scale, centerX: (pts[0].x + pts[1].x) / 2, centerY: (pts[0].y + pts[1].y) / 2 };
      drag = null; return;
    }
    if (event.target.closest('.canvas-node') || event.button > 0) return;
    drag = { kind: 'pan', pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: tx, originY: ty, moved: false };
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (activePointers.has(event.pointerId)) activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchStart && activePointers.size >= 2) {
      const pts = [...activePointers.values()]; const distance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
      const rect = canvas.getBoundingClientRect(); const localX = pinchStart.centerX - rect.left, localY = pinchStart.centerY - rect.top;
      const next = clamp(pinchStart.scale * distance / Math.max(1, pinchStart.distance), .3, 2.5); const ratio = next / scale;
      tx = localX - (localX - tx) * ratio + (cx - pinchStart.centerX); ty = localY - (localY - ty) * ratio + (cy - pinchStart.centerY); scale = next; applyTransform(); return;
    }
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.kind === 'pan') { tx = drag.originX + dx; ty = drag.originY + dy; applyTransform(); }
    else if (drag.kind === 'node') {
      drag.node.x = drag.originX + dx / scale; drag.node.y = drag.originY + dy / scale;
      drag.el.style.left = `${drag.node.x}px`; drag.el.style.top = `${drag.node.y}px`; drawEdges();
    }
  });
  function endPointer(event) {
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) pinchStart = null;
    if (drag && drag.pointerId === event.pointerId) {
      if (drag.kind === 'node' && drag.moved) { savedPositions[drag.node.id] = { x: drag.node.x, y: drag.node.y }; save(STORAGE.positions, savedPositions); }
      drag = null;
    }
  }
  canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', event => { event.preventDefault(); zoomAt(event.clientX, event.clientY, event.deltaY < 0 ? 1.1 : .9); }, { passive: false });

  function markRead(id) { const slug = id.replace('post:', ''); if (!read.includes(slug)) { read.push(slug); save(STORAGE.read, read); renderNodes(); updateListRead(slug); } }
  function updateListRead(slug) { const post = postsById.get(slug); if (!post) return; document.querySelectorAll(`.post-list-card a[href="${post.url}"]`).forEach(a => a.classList.add('is-read-link')); }
  function openPost(node) {
    activeNode = node.id; drawEdges(); markRead(node.id);
    const post = postsById.get(node.id.replace('post:', '')); if (!post) return;
    detailContent.innerHTML = `<span class="section-kicker">${escapeHtml(post.date)} · ${post.minutes} 分钟阅读</span><h2>${escapeHtml(post.title)}</h2><p class="detail-summary">${escapeHtml(post.summary)}</p><div class="article-tags">${post.tags.map(t => `<button class="tag" data-detail-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('')}</div><a class="detail-read" href="${post.url}">阅读全文 <span>↗</span></a><div class="related-box"><span class="section-kicker">CONNECTED IDEAS</span><h3>相关主题</h3>${post.tags.map(t => `<button class="related-tag" data-detail-tag="${escapeHtml(t)}">✳ ${escapeHtml(t)} <span>查看关联文章 →</span></button>`).join('')}</div>`;
    detail.setAttribute('aria-hidden', 'false'); detail.classList.add('open');
    if (window.innerWidth < 700) { panelBackdrop.hidden = false; panelBackdrop.classList.add('visible'); }
    detailContent.querySelectorAll('[data-detail-tag]').forEach(button => button.addEventListener('click', () => { closeDetail(); filterTag(button.dataset.detailTag); }));
    centerNode(node);
  }
  function closeDetail() { detail.classList.remove('open'); detail.setAttribute('aria-hidden', 'true'); panelBackdrop.classList.remove('visible'); setTimeout(() => { if (!skillPanel.classList.contains('open')) panelBackdrop.hidden = true; }, 250); }
  function filterTag(tag) {
    document.querySelectorAll('.filter-chip').forEach(button => button.classList.toggle('active', button.dataset.tag === tag));
    const search = document.getElementById('list-search'); search.value = '';
    document.querySelectorAll('.post-list-card').forEach(card => { const post = data.posts.find(p => p.url === card.querySelector('.list-title').getAttribute('href')); card.hidden = tag !== 'all' && !post.tags.includes(tag); });
    document.getElementById('all-posts').scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
    announce(tag === 'all' ? '显示所有文章' : `正在浏览「${tag}」主题`);
  }
  document.getElementById('tag-filters')?.addEventListener('click', event => { const button = event.target.closest('[data-tag]'); if (button) filterTag(button.dataset.tag); });
  document.getElementById('list-search')?.addEventListener('input', event => {
    const query = event.target.value.trim().toLowerCase(); document.querySelectorAll('.post-list-card').forEach(card => card.hidden = !card.textContent.toLowerCase().includes(query));
    document.querySelectorAll('.filter-chip').forEach(button => button.classList.toggle('active', button.dataset.tag === 'all'));
  });

  function showDrawer() { overlay.hidden = false; requestAnimationFrame(() => overlay.classList.add('visible')); drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); document.body.classList.add('no-scroll'); }
  function closeDrawer() { overlay.classList.remove('visible'); drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); document.body.classList.remove('no-scroll'); setTimeout(() => overlay.hidden = true, 250); }
  function showSkills() { panelBackdrop.hidden = false; requestAnimationFrame(() => panelBackdrop.classList.add('visible')); skillPanel.classList.add('open'); skillPanel.setAttribute('aria-hidden', 'false'); document.body.classList.add('no-scroll'); }
  function closeSkills() { skillPanel.classList.remove('open'); skillPanel.setAttribute('aria-hidden', 'true'); if (!detail.classList.contains('open')) { panelBackdrop.classList.remove('visible'); setTimeout(() => panelBackdrop.hidden = true, 250); } document.body.classList.remove('no-scroll'); }
  overlay.addEventListener('click', closeDrawer); panelBackdrop.addEventListener('click', () => { closeSkills(); closeDetail(); });
  document.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-category]').forEach(b => b.classList.toggle('active', b === button));
    document.querySelectorAll('.skill-card').forEach(card => card.hidden = button.dataset.category !== '全部' && card.querySelector('em').textContent !== button.dataset.category);
  }));
  document.querySelectorAll('[data-tag-go]').forEach(button => button.addEventListener('click', () => { closeDrawer(); filterTag(button.dataset.tagGo); }));

  function setPrompt(value, focusEnd) { prompt.value = value; prompt.focus(); if (focusEnd) prompt.setSelectionRange(value.length, value.length); }
  function matchSlash() { const before = prompt.value.slice(0, prompt.selectionStart); const match = before.match(/(?:^|\s)\/([^\s]*)$/); if (match) { showSkills(); } }
  prompt.addEventListener('input', matchSlash);
  prompt.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submitPrompt(); }
    if (event.key === 'Escape') { closeSkills(); prompt.blur(); }
    if (event.key === '@') setTimeout(showMentions, 0);
  });
  function showMentions() {
    const matches = prompt.value.match(/(?:^|\s)@([^\s]*)$/); if (!matches) return;
    const query = matches[1].toLowerCase(); const available = postNodes.filter(n => n.title.toLowerCase().includes(query)).slice(0, 5);
    if (!available.length) { announce('没有找到匹配文章'); return; }
    const existing = document.getElementById('mention-menu'); existing?.remove();
    const menu = document.createElement('div'); menu.id = 'mention-menu'; menu.className = 'mention-menu';
    menu.innerHTML = available.map(n => `<button data-mention="${escapeHtml(n.id)}"><span>＠</span><span><strong>${escapeHtml(n.title)}</strong><small>${escapeHtml(n.summary)}</small></span></button>`).join('');
    document.querySelector('.prompt-card').appendChild(menu);
    menu.querySelectorAll('[data-mention]').forEach(button => button.addEventListener('click', () => {
      const node = nodeById.get(button.dataset.mention); const slug = node.id.replace('post:', '');
      setPrompt(prompt.value.replace(/(?:^|\s)@[^\s]*$/, ` @${node.title} `).trimStart(), true); menu.remove(); announce(`已引用「${node.title}」`); prompt.dataset.context = slug;
    }));
  }
  document.addEventListener('click', event => { if (!event.target.closest('.prompt-card')) document.getElementById('mention-menu')?.remove(); });
  function submitPrompt(value) {
    if (typeof value === 'string') setPrompt(value, true);
    const raw = prompt.value.trim(); if (!raw) { announce('先写下一个主题，或选择一项阅读技能'); return; }
    closeSkills(); document.getElementById('mention-menu')?.remove();
    const slash = raw.match(/^\/(搜索|摘要|关联|路径|最新)\s*(.*)$/);
    let query = raw;
    if (slash) { const [, command, rest] = slash; query = rest.trim(); if (command === '最新') query = ''; if (!query && command !== '最新') { setPrompt(`/${command} `, true); announce('输入一个关键词，继续探索'); return; } }
    const mention = prompt.dataset.context; let matches = postNodes.filter(n => {
      const post = postsById.get(n.id.replace('post:', ''));
      if (mention && n.id.endsWith(mention)) return true;
      if (!query) return true;
      const q = query.replace(/^@/, '').toLowerCase();
      return `${n.title} ${n.summary} ${n.tags.join(' ')}`.toLowerCase().includes(q) || q.split(/\s+/).some(word => word.length > 1 && `${n.title} ${n.summary} ${n.tags.join(' ')}`.toLowerCase().includes(word));
    });
    if (slash?.[1] === '最新') matches = [...postNodes].sort((a, b) => b.date.localeCompare(a.date));
    if (slash?.[1] === '关联' && mention) { const selected = nodeById.get(`post:${mention}`); matches = postNodes.filter(n => n.id !== selected?.id && n.tags.some(t => selected?.tags.includes(t))); }
    document.querySelectorAll('.canvas-node').forEach(el => el.classList.remove('node-match'));
    document.querySelectorAll('.edge').forEach(el => el.classList.remove('edge-active'));
    if (!matches.length) { announce('没有找到相关内容，试试更短的关键词'); return; }
    const target = matches[0]; const el = world.querySelector(`[data-node-id="${CSS.escape(target.id)}"]`);
    matches.forEach(n => world.querySelector(`[data-node-id="${CSS.escape(n.id)}"]`)?.classList.add('node-match'));
    activeNode = target.id; drawEdges(); centerNode(target); announce(`${matches.length} 篇相关内容，已聚焦「${target.title}」`); setTimeout(() => openPost(target), 250);
    prompt.dataset.context = '';
  }
  function searchPanel() { setPrompt('', false); prompt.placeholder = '搜索文章标题、主题或关键词…'; prompt.focus(); }

  document.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action) {
      switch (action) {
        case 'menu': showDrawer(); break; case 'close-drawer': closeDrawer(); break; case 'skills': showSkills(); break; case 'close-panel': closeSkills(); break;
        case 'close-detail': closeDetail(); break; case 'fit': fitCanvas(); break; case 'search': searchPanel(); break;
        case 'outline': document.getElementById('all-posts').scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' }); break;
        case 'history': openReadingFlow(); break; case 'comments': showAbout(); break; case 'new': prompt.focus(); announce('写下你想探索的主题'); break;
        case 'send': submitPrompt(); break; case 'mode': mode = (mode + 1) % modes.length; document.getElementById('mode-button').textContent = `${modes[mode]}⌄`; announce(`已切换到${modes[mode]}模式`); break;
        case 'zoom-menu': scale = scale > 1.2 ? .75 : scale + .25; applyTransform(); break;
        case 'like': event.target.closest('button').classList.toggle('liked'); announce('已记下这份喜欢'); break;
        case 'help': showAbout(); break; case 'attach': showMentions(); prompt.focus(); break;
        case 'dismiss-onboarding': dismissOnboarding(); break;
      }
    }
    const command = event.target.closest('[data-command]')?.dataset.command;
    if (command) { closeSkills(); setPrompt(command, true); }
  });
  function openReadingFlow() {
    const count = read.length;
    detailContent.innerHTML = `<span class="section-kicker">YOUR READING FLOW</span><h2>阅读流</h2><p class="detail-summary">已读 ${count} 篇 · 进度保存在当前设备</p>${data.posts.map(post => `<div class="flow-item"><span class="flow-check ${read.includes(post.id) ? 'done' : ''}">${read.includes(post.id) ? '✓' : '○'}</span><a href="${post.url}">${escapeHtml(post.title)}</a><small>${escapeHtml(post.date)}</small></div>`).join('')}<button class="text-button clear-progress">清除本机阅读进度</button>`;
    detail.classList.add('open'); detail.setAttribute('aria-hidden', 'false'); detailContent.querySelector('.clear-progress').addEventListener('click', () => { read = []; save(STORAGE.read, read); renderNodes(); closeDetail(); announce('阅读进度已清除'); });
  }
  function showAbout() {
    detailContent.innerHTML = `<span class="section-kicker">A QUIET PLACE TO THINK</span><h2>欢迎来到 Canvas。</h2><p class="detail-summary">这是一张属于阅读的画布。文章是节点，共同主题是连接。无需账户，阅读进度与画布位置都只保存在你的设备上。</p><div class="about-shortcuts"><p><kbd>拖动</kbd> 空白处平移画布</p><p><kbd>滚轮</kbd> 以指针为中心缩放</p><p><kbd>/</kbd> 打开阅读技能</p><p><kbd>@</kbd> 引用一篇文章</p></div>`;
    detail.classList.add('open'); detail.setAttribute('aria-hidden', 'false');
  }
  function dismissOnboarding() { document.getElementById('onboarding').hidden = true; try { localStorage.setItem(STORAGE.intro, 'dismissed'); } catch (_) {} }
  function showOnboarding() { if (!localStorage.getItem(STORAGE.intro) && data.posts.length) document.getElementById('onboarding').hidden = false; }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { closeDrawer(); closeSkills(); closeDetail(); document.getElementById('onboarding').hidden && (document.getElementById('onboarding').hidden = true); }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchPanel(); }
  });
  window.addEventListener('resize', () => { drawEdges(); if (window.innerWidth > 700) panelBackdrop.hidden = true; });
  renderNodes();
  document.querySelectorAll('.post-list-card').forEach(card => { const link = card.querySelector('.list-title'); if (read.includes(link.href.split('/').filter(Boolean).pop())) link.classList.add('is-read-link'); });
  requestAnimationFrame(fitCanvas);
  setTimeout(showOnboarding, 500);
})();
