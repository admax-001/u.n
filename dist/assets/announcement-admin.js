'use strict';

(() => {
  if (!document.body.classList.contains('admin-page')) return;
  const main = document.querySelector('.admin-main');
  if (!main || document.getElementById('announcement-admin-panel')) return;

  const panel = document.createElement('section');
  panel.id = 'announcement-admin-panel';
  panel.className = 'admin-crud-panel';
  panel.innerHTML = `
    <header class="admin-crud-head"><div><h2>前台公告</h2><span class="admin-crud-status" id="announcement-admin-status">正在读取公告设置…</span></div></header>
    <form class="admin-crud-form" id="announcement-admin-form">
      <label class="wide">公告内容<textarea name="text" maxlength="1000" rows="3" placeholder="输入显示在首页的公告内容"></textarea></label>
      <label>前台显示<select name="enabled"><option value="true">启用</option><option value="false">停用</option></select></label>
      <div class="actions"><button class="admin-crud-button primary" type="submit">保存公告</button><button class="admin-crud-button" type="button" id="announcement-admin-reload">重新加载</button></div>
    </form>`;
  main.append(panel);

  const form = panel.querySelector('#announcement-admin-form');
  const status = panel.querySelector('#announcement-admin-status');
  const setStatus = (text, isError = false) => {
    status.textContent = text;
    status.classList.toggle('admin-crud-error', isError);
  };
  async function call(method = 'GET', body) {
    const response = await fetch('/api/v1/admin/announcement', {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.code !== 0) throw new Error(payload?.message || `请求失败 (${response.status})`);
    return payload.data;
  }
  async function load() {
    setStatus('正在读取公告设置…');
    try {
      const data = await call();
      form.elements.text.value = data.text || '';
      form.elements.enabled.value = String(Boolean(data.enabled));
      setStatus(data.updatedAt ? `已加载 · ${data.updatedAt}` : '尚未设置公告');
    } catch (error) { setStatus(error.message || '公告读取失败', true); }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    setStatus('正在保存…');
    try {
      const result = await call('PUT', { text: form.elements.text.value, enabled: form.elements.enabled.value === 'true' });
      setStatus(result.enabled ? '保存成功，公告已启用' : '保存成功，公告已停用');
    } catch (error) { setStatus(error.message || '公告保存失败', true); }
    finally { submit.disabled = false; }
  });
  panel.querySelector('#announcement-admin-reload').addEventListener('click', load);
  load();
})();
