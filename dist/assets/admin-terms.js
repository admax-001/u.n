'use strict';

(function () {
  if (!document.body.classList.contains('admin-page')) return;
  const allowed = ['categories', 'tags'];
  const resource = allowed.includes(location.pathname.split('/').filter(Boolean).at(-1))
    ? location.pathname.split('/').filter(Boolean).at(-1)
    : 'categories';

  const panel = document.querySelector('.admin-crud-panel');
  if (!panel) return;

  const status = document.createElement('span');
  status.className = 'admin-crud-status';
  panel.prepend(status);

  const host = document.querySelector('#crud-content');
  if (!host) return;

  async function api(path, options = {}) {
    const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) } });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.code !== 0) throw new Error(payload?.message || `请求失败 (${response.status})`);
    return payload.data;
  }
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));

  async function load() {
    try {
      status.textContent = '正在读取独立分类/标签…';
      const data = await api(`/api/v1/admin/terms/${resource}?page_size=100`);
      host.innerHTML = `
        <div class="admin-crud-head"><h2>${resource === 'categories' ? '分类管理' : '标签管理'}</h2><button type="button" class="admin-crud-button primary" id="term-create">新增${resource === 'categories' ? '分类' : '标签'}</button></div>
        <form class="admin-crud-form" id="term-form" hidden>
          <label>名称<input name="name" maxlength="64" required></label>
          <label>Slug<input name="slug" maxlength="120" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="留空自动生成"></label>
          <label>排序<input name="sortOrder" type="number" min="0" max="1000000" value="0"></label>
          <label>启用<select name="enabled"><option value="true">是</option><option value="false">否</option></select></label>
          <label class="wide">说明<textarea name="description" maxlength="1000"></textarea></label>
          <div class="actions"><button class="admin-crud-button primary" type="submit">保存</button><button class="admin-crud-button" type="button" id="term-cancel">取消</button></div>
        </form>
        <div class="admin-crud-list">${(data.items || []).map(item => `<div class="admin-crud-row"><div><strong>${esc(item.name)}</strong><small>${esc(item.slug)} · ${item.enabled ? '启用' : '停用'} · 排序 ${item.sortOrder}</small></div><div class="admin-crud-actions"><button type="button" class="admin-crud-button" data-edit="${esc(item.slug)}">编辑</button><button type="button" class="admin-crud-button danger" data-delete="${esc(item.slug)}">删除</button></div></div>`).join('') || '<p class="admin-crud-message">暂无记录。</p>'}</div>`;

      const form = host.querySelector('#term-form');
      let editing = null;
      host.querySelector('#term-create').addEventListener('click', () => { editing = null; form.reset(); form.elements.sortOrder.value = '0'; form.elements.enabled.value = 'true'; form.hidden = false; form.elements.name.focus(); });
      host.querySelector('#term-cancel').addEventListener('click', () => { form.hidden = true; editing = null; });
      host.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', async () => {
        const item = await api(`/api/v1/admin/terms/${resource}/${encodeURIComponent(button.dataset.edit)}`);
        editing = item.slug;
        for (const key of ['name', 'slug', 'description', 'sortOrder']) form.elements[key].value = item[key] ?? '';
        form.elements.enabled.value = String(Boolean(item.enabled));
        form.hidden = false;
      }));
      host.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
        if (!confirm(`确定删除此${resource === 'categories' ? '分类' : '标签'}？关联文章不会被删除。`)) return;
        await api(`/api/v1/admin/terms/${resource}/${encodeURIComponent(button.dataset.delete)}`, { method: 'DELETE' });
        await load();
      }));
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const raw = Object.fromEntries(new FormData(form));
        const body = { name: raw.name, slug: raw.slug || undefined, description: raw.description, sortOrder: Number(raw.sortOrder || 0), enabled: raw.enabled === 'true' };
        await api(`/api/v1/admin/terms/${resource}${editing ? `/${encodeURIComponent(editing)}` : ''}`, { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body) });
        form.hidden = true;
        await load();
      });
      status.textContent = '数据已同步';
    } catch (error) { status.textContent = error.message || '读取失败'; status.classList.add('admin-crud-error'); }
  }
  load();
})();
