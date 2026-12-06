'use strict';

(() => {
  if (!document.body.classList.contains('admin-page')) return;
  const module = location.pathname.split('/').filter(Boolean).at(-1);
  const modules = new Set(['users', 'appearance', 'plugins', 'tools', 'settings', 'maintenance']);
  if (!modules.has(module)) return;

  const main = document.querySelector('.admin-main');
  if (!main) return;
  main.querySelector('.admin-unavailable')?.remove();

  const panel = document.createElement('section');
  panel.className = 'admin-crud-panel';
  panel.innerHTML = `<header class="admin-crud-head"><div><h2>${({
    users: '管理员账户', appearance: '站点外观', plugins: '内置功能组件',
    tools: '站点工具', settings: '站点设置', maintenance: '系统维护',
  })[module]}</h2><span class="admin-crud-status" id="system-status">正在读取…</span></div></header><div id="system-content"></div>`;
  main.append(panel);
  const status = panel.querySelector('#system-status');
  const content = panel.querySelector('#system-content');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));

  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.code !== 0) throw new Error(payload?.message || `请求失败 (${response.status})`);
    return payload.data;
  }
  function showError(error) {
    status.textContent = error.message || '操作失败';
    status.classList.add('admin-crud-error');
  }
  function setStatus(text) {
    status.textContent = text;
    status.classList.remove('admin-crud-error');
  }
  function field(label, name, value = '', type = 'text', wide = false) {
    const required = name === 'password' ? ' required minlength="12"' : '';
    return `<label class="${wide ? 'wide' : ''}">${label}<input name="${name}" type="${type}" value="${escape(value)}"${required}></label>`;
  }
  async function loadUsers() {
    const [result, me] = await Promise.all([
      api('/api/v1/admin/users?page_size=100'),
      api('/api/v1/auth/me'),
    ]);
    if (me.authMode === 'environment') {
      content.innerHTML = '<p class="admin-crud-message">当前使用 Worker Secret 单密码登录。请在 Cloudflare Worker → Settings → Variables and Secrets 中修改 ADMIN_PASSWORD；用户密码不在此页面保存。</p>';
      setStatus('环境变量密码模式');
      return;
    }
    content.innerHTML = `<form class="admin-crud-form" id="user-form">
      ${field('用户名', 'username', '', 'text')}
      ${field('密码（新建至少 12 位；编辑时留空表示不变）', 'password', '', 'password')}
      <div class="actions"><button class="admin-crud-button primary" type="submit" id="user-submit">创建管理员</button><button class="admin-crud-button" type="button" id="user-cancel" hidden>取消</button></div>
    </form><div class="admin-crud-list">${result.items.map(user => `<article class="admin-crud-row"><div><strong>${escape(user.username)}</strong><small>创建于 ${escape(user.createdAt || '未知')}${Number(user.id) === Number(me.id) ? ' · 当前账户' : ''}</small></div><div class="admin-crud-actions"><button class="admin-crud-button" type="button" data-edit="${user.id}">编辑</button>${Number(user.id) === Number(me.id) ? '' : `<button class="admin-crud-button danger" type="button" data-delete="${user.id}">删除</button>`}</div></article>`).join('')}</div>`;
    let editingId = null;
    const form = content.querySelector('#user-form');
    const cancel = content.querySelector('#user-cancel');
    const submit = content.querySelector('#user-submit');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const body = { username: form.elements.username.value.trim() };
      if (form.elements.password.value) body.password = form.elements.password.value;
      try {
        await api(editingId ? `/api/v1/admin/users/${editingId}` : '/api/v1/admin/users', {
          method: editingId ? 'PATCH' : 'POST',
          body: JSON.stringify(body),
        });
        setStatus(editingId ? '管理员已更新' : '管理员已创建');
        await loadUsers();
      } catch (error) { showError(error); }
    });
    content.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', async () => {
      try {
        const user = await api(`/api/v1/admin/users/${button.dataset.edit}`);
        editingId = user.id;
        form.elements.username.value = user.username;
        form.elements.password.value = '';
        form.elements.password.required = false;
        submit.textContent = '保存管理员';
        cancel.hidden = false;
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        form.elements.username.focus();
      } catch (error) { showError(error); }
    }));
    cancel.addEventListener('click', () => {
      editingId = null;
      form.reset();
      form.elements.password.required = true;
      submit.textContent = '创建管理员';
      cancel.hidden = true;
    });
    content.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
      if (!confirm('确定删除此管理员账户？')) return;
      try {
        await api(`/api/v1/admin/users/${button.dataset.delete}`, { method: 'DELETE' });
        setStatus('管理员已删除');
        await loadUsers();
      } catch (error) { showError(error); }
    }));
    setStatus(`${result.total} 个管理员`);
  }
  async function loadSettings() {
    const settings = await api('/api/v1/admin/settings');
    const keys = module === 'appearance'
      ? [['theme_ink', '文字颜色', '#17191d'], ['theme_blue', '强调色', '#498dff'], ['theme_paper', '页面底色', '#ffffff']]
      : [['site_title', '站点名称', 'Canvas'], ['site_description', '站点描述', '在一张安静的画布上探索文章、主题与彼此之间的连接。']];
    content.innerHTML = `<form class="admin-crud-form" id="settings-form">${keys.map(([key, label, defaultValue]) => field(label, key, settings[key] || defaultValue, module === 'appearance' ? 'color' : 'text')).join('')}
      <div class="actions"><button class="admin-crud-button primary" type="submit">保存设置</button></div></form>`;
    content.querySelector('#settings-form').addEventListener('submit', async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.currentTarget));
      try {
        await api('/api/v1/admin/settings', { method: 'PUT', body: JSON.stringify({ settings: values }) });
        setStatus('设置已保存；公开页面会在刷新后应用');
      } catch (error) { showError(error); }
    });
    setStatus('设置已加载');
  }
  async function loadPlugins() {
    const result = await api('/api/v1/admin/plugins');
    content.innerHTML = `<div class="admin-crud-list">${result.items.map(plugin => `<article class="admin-crud-row"><div><strong>${escape(plugin.name)}</strong><small>${escape(plugin.description)}</small></div><label>启用 <input type="checkbox" data-plugin="${escape(plugin.slug)}" ${plugin.enabled ? 'checked' : ''}></label></article>`).join('')}</div>`;
    content.querySelectorAll('[data-plugin]').forEach(input => input.addEventListener('change', async () => {
      input.disabled = true;
      try {
        await api(`/api/v1/admin/plugins/${encodeURIComponent(input.dataset.plugin)}`, {
          method: 'PATCH',
          body: JSON.stringify({ enabled: input.checked }),
        });
        setStatus('组件状态已更新');
      } catch (error) {
        input.checked = !input.checked;
        showError(error);
      } finally { input.disabled = false; }
    }));
    setStatus(`${result.total} 个内置组件`);
  }
  async function loadTools() {
    const health = await api('/api/v1/admin/maintenance');
    content.innerHTML = `<p class="admin-crud-message">D1：${escape(health.database)} · 管理员：${health.administrators} · 文章：${health.posts} · 待审核评论：${health.pendingComments}</p>
      <div class="admin-crud-actions"><button class="admin-crud-button primary" id="export-data" type="button">导出站点数据</button><a class="admin-crud-button" href="/api/v1/admin/maintenance">重新检查</a></div>`;
    content.querySelector('#export-data').addEventListener('click', async () => {
      try {
        const response = await fetch('/api/v1/admin/tools', { credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.message || `导出失败 (${response.status})`);
        }
        const blob = await response.blob();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'canvas-backup.json';
        link.click();
        URL.revokeObjectURL(link.href);
      } catch (error) { showError(error); }
    });
    setStatus(`检查于 ${health.checkedAt}`);
  }
  async function loadMaintenance() {
    const health = await api('/api/v1/admin/maintenance');
    content.innerHTML = `<p class="admin-crud-message">D1：${escape(health.database)} · 待清理登录记录：${health.cleanupCandidates.authAttempts} · 旧访客记录：${health.cleanupCandidates.visitors}</p>
      <button class="admin-crud-button danger" id="cleanup" type="button">清理过期记录</button>`;
    content.querySelector('#cleanup').addEventListener('click', async () => {
      if (!confirm('清理超过 90 天的登录限流记录和超过 365 天的访客/阅读统计？此操作不可撤销。')) return;
      try {
        const result = await api('/api/v1/admin/maintenance', { method: 'POST', body: '{}' });
        setStatus(`已清理 ${result.cleaned.authAttempts + result.cleaned.visitors + result.cleaned.reads} 条记录`);
        await loadMaintenance();
      } catch (error) { showError(error); }
    });
    setStatus(`D1 正常 · 检查于 ${health.checkedAt}`);
  }

  const loaders = {
    users: loadUsers,
    appearance: loadSettings,
    settings: loadSettings,
    plugins: loadPlugins,
    tools: loadTools,
    maintenance: loadMaintenance,
  };
  loaders[module]().catch(showError);
})();
