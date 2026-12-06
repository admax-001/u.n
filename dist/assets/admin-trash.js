'use strict';

(() => {
  if (!document.body.classList.contains('admin-page')) return;
  const segments = location.pathname.split('/').filter(Boolean);
  const isTrashPage = segments.includes('trash');
  const postsPage = segments.at(-1) === 'posts' || isTrashPage;
  if (!postsPage) return;

  const main = document.querySelector('.admin-main');
  if (!main) return;
  if (isTrashPage) {
    document.querySelector('.admin-crud-panel')?.setAttribute('hidden', '');
    const panel = document.createElement('section');
    panel.className = 'admin-crud-panel';
    panel.innerHTML = `<header class="admin-crud-head"><div><h2>文章回收站</h2><span class="admin-crud-status" id="trash-status">正在读取回收站…</span></div><a class="admin-crud-button" href="/admin/posts/">返回文章</a></header><div class="admin-crud-list" id="trash-list"></div>`;
    main.append(panel);
    const status = panel.querySelector('#trash-status');
    const list = panel.querySelector('#trash-list');
    const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
    async function api(url, options = {}) {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) } });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.code !== 0) throw new Error(payload?.message || `请求失败 (${response.status})`);
      return payload.data;
    }
    async function load() {
      status.textContent = '正在读取回收站…';
      list.replaceChildren();
      try {
        const data = await api('/api/v1/admin/posts?status=trash&type=all&page_size=100');
        const posts = data.items || [];
        list.innerHTML = posts.map(post => `<article class="admin-crud-row"><div><strong>${esc(post.title)}</strong><small>${esc(post.slug)} · 删除于 ${esc(post.deletedAt || '未知时间')} · ${(post.tags || []).map(esc).join(', ')}</small></div><div class="admin-crud-actions"><button class="admin-crud-button" type="button" data-restore="${esc(post.slug)}">恢复</button><button class="admin-crud-button danger" type="button" data-purge="${esc(post.slug)}">永久删除</button></div></article>`).join('') || '<p class="admin-crud-message">回收站为空。</p>';
        list.querySelectorAll('[data-restore]').forEach(button => button.addEventListener('click', async () => {
          button.disabled = true;
          try { await api(`/api/v1/admin/posts/${encodeURIComponent(button.dataset.restore)}`, { method: 'POST', body: JSON.stringify({ action: 'restore' }) }); await load(); }
          catch (error) { status.textContent = error.message || '恢复失败'; status.classList.add('admin-crud-error'); button.disabled = false; }
        }));
        list.querySelectorAll('[data-purge]').forEach(button => button.addEventListener('click', async () => {
          const title = button.closest('.admin-crud-row').querySelector('strong').textContent;
          if (!confirm(`永久删除「${title}」？此操作无法撤销。`)) return;
          button.disabled = true;
          try { await api(`/api/v1/admin/posts/${encodeURIComponent(button.dataset.purge)}`, { method: 'POST', body: JSON.stringify({ action: 'purge' }) }); await load(); }
          catch (error) { status.textContent = error.message || '永久删除失败'; status.classList.add('admin-crud-error'); button.disabled = false; }
        }));
        status.textContent = `${posts.length} 篇文章在回收站`;
        status.classList.remove('admin-crud-error');
      } catch (error) { status.textContent = error.message || '无法读取回收站'; status.classList.add('admin-crud-error'); }
    }
    load();
    return;
  }

  const panel = document.querySelector('.admin-crud-panel');
  if (!panel || panel.querySelector('[data-trash-link]')) return;
  const head = panel.querySelector('.admin-crud-head');
  const link = document.createElement('a');
  link.href = '/admin/posts/trash/';
  link.className = 'admin-crud-button';
  link.dataset.trashLink = 'true';
  link.textContent = '回收站';
  head?.append(link);
})();
