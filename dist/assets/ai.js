(function () {
  'use strict';
  const prompt = document.getElementById('prompt-input');
  const send = document.querySelector('[data-action="send"]');
  const controls = document.querySelector('.prompt-controls');
  const dataEl = document.getElementById('canvas-data');
  if (!prompt || !send || !controls || !dataEl) return;
  let data;
  try { data = JSON.parse(dataEl.textContent); } catch (_) { return; }
  const providerSelect = document.createElement('select');
  providerSelect.className = 'ai-provider';
  providerSelect.setAttribute('aria-label', '选择 AI 服务');
  providerSelect.innerHTML = '<option value="cloudflare">Cloudflare AI</option><option value="openrouter">OpenRouter</option>';
  controls.insertBefore(providerSelect, send);
  const savedProvider = localStorage.getItem('canvas-ai-provider-v1');
  if (savedProvider === 'cloudflare' || savedProvider === 'openrouter') providerSelect.value = savedProvider;
  providerSelect.addEventListener('change', () => { try { localStorage.setItem('canvas-ai-provider-v1', providerSelect.value); } catch (_) {} });
  const detail = document.getElementById('detail-panel');
  const detailContent = document.getElementById('detail-content');
  const toast = document.getElementById('toast');
  const modePill = document.getElementById('mode-button');
  const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let busy = false;
  function announce(message) {
    if (!toast) return;
    toast.textContent = message; toast.classList.add('visible');
    clearTimeout(announce.timer); announce.timer = setTimeout(() => toast.classList.remove('visible'), 2800);
  }
  function modeValue() {
    const label = modePill?.textContent || '';
    return label.includes('对照') ? 'compare' : label.includes('路径') ? 'path' : 'qa';
  }
  function relevantContext(question) {
    const selected = prompt.dataset.context;
    const q = question.toLowerCase();
    const ranked = data.posts.map(post => {
      const haystack = `${post.title} ${post.summary} ${(post.tags || []).join(' ')}`.toLowerCase();
      const score = q.split(/\s+/).filter(word => word.length > 1 && haystack.includes(word)).length;
      return { post, score };
    }).sort((a, b) => b.score - a.score);
    const chosen = [];
    if (selected) {
      const post = data.posts.find(item => item.id === selected);
      if (post) chosen.push(post);
    }
    for (const item of ranked) {
      if (chosen.length >= 3) break;
      if (item.score > 0 && !chosen.some(post => post.id === item.post.id)) chosen.push(item.post);
    }
    return chosen.map(post => ({
      title: post.title,
      summary: post.summary || '',
      excerpt: String(post.body || '').slice(0, 1800)
    }));
  }
  function openAnswer(answer, provider, sources) {
    const sourceMarkup = sources?.length
      ? `<div class="ai-sources"><strong>参考文章</strong>${sources.map(title => {
          const post = data.posts.find(item => item.title === title);
          return post ? `<a href="${escapeHtml(post.url)}">${escapeHtml(title)} ↗</a>` : '';
        }).join('')}</div>` : '<p class="ai-no-sources">本次没有匹配到站内文章，回答可能不受博客内容支持。</p>';
    detailContent.innerHTML = `<span class="section-kicker">AI READING ASSISTANT · ${provider === 'openrouter' ? 'OPENROUTER' : 'CLOUDFLARE AI'}</span><h2>探索结果</h2><div class="ai-answer">${escapeHtml(answer)}</div>${sourceMarkup}<p class="ai-disclaimer">AI 回答可能有误，请结合原文核实。问题与文章内容会发送至所选服务商处理。</p>`;
    detail.classList.add('open'); detail.setAttribute('aria-hidden', 'false');
  }
  async function ask() {
    const question = prompt.value.trim();
    if (!question || busy) return;
    busy = true;
    send.disabled = true;
    send.setAttribute('aria-label', '正在请求 AI');
    const provider = providerSelect.value;
    announce('正在整理文章并请求 AI…');
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ question, provider, mode: modeValue(), context: relevantContext(question) })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `AI 请求失败 (${response.status})`);
      openAnswer(result.answer, result.provider, result.sources);
      announce('回答已生成');
    } catch (error) {
      announce(error.message || 'AI 服务暂不可用；可以继续使用本地搜索和阅读技能。');
    } finally {
      busy = false;
      send.disabled = false;
      send.setAttribute('aria-label', '开始探索');
    }
  }
  function isSlashCommand() { return /^\s*\/(搜索|摘要|关联|路径|最新)(?:\s|$)/.test(prompt.value); }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action="send"]');
    if (!button || isSlashCommand()) return;
    event.preventDefault(); event.stopImmediatePropagation();
    ask();
  }, true);
  document.addEventListener('keydown', event => {
    if (event.target !== prompt || event.key !== 'Enter' || event.shiftKey || isSlashCommand()) return;
    event.preventDefault(); event.stopImmediatePropagation();
    ask();
  }, true);
})();
