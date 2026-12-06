'use strict';

const table = document.createElement('style');
table.textContent = `
.admin-crud-panel{margin:18px 0;padding:20px;border:1px solid #e8edf0;border-radius:8px;background:#fff}
.admin-crud-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
.admin-crud-head h2{margin:0;font-size:17px;color:#293138}.admin-crud-tabs{display:flex;gap:7px;flex-wrap:wrap}
.admin-crud-tabs a,.admin-crud-button{display:inline-flex;align-items:center;justify-content:center;min-height:32px;padding:0 11px;border:1px solid #e2e8eb;border-radius:5px;background:#fff;color:#5d6a72;font-size:11px;text-decoration:none;cursor:pointer}
.admin-crud-tabs a.active,.admin-crud-button.primary{background:#252d33;border-color:#252d33;color:white}
.admin-crud-button.danger{color:#a64d4d}.admin-crud-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0 18px;padding:15px;background:#f8fafb;border:1px solid #edf1f3;border-radius:6px}
.admin-crud-form label{display:grid;gap:5px;color:#68757d;font-size:11px}.admin-crud-form input,.admin-crud-form textarea,.admin-crud-form select{width:100%;padding:9px;border:1px solid #dfe6e9;border-radius:4px;background:white;color:#293138;font:inherit}.admin-crud-form textarea{min-height:85px;resize:vertical}.admin-crud-form .wide{grid-column:1/-1}.admin-crud-form .actions{display:flex;gap:8px;grid-column:1/-1}
.admin-crud-list{display:grid;gap:8px}.admin-crud-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border:1px solid #edf1f3;border-radius:5px}.admin-crud-row strong{display:block;color:#354149;font-size:12px}.admin-crud-row small{display:block;margin-top:4px;color:#8a969d;font-size:10px;overflow-wrap:anywhere}.admin-crud-actions{display:flex;gap:6px;flex:none}.admin-crud-status{color:#85929a;font-size:10px}.admin-crud-message{padding:10px;color:#77848c;font-size:11px}.admin-crud-error{color:#aa4b4b}
@media(max-width:650px){.admin-crud-panel{padding:14px}.admin-crud-form{grid-template-columns:1fr}.admin-crud-row{align-items:flex-start;flex-direction:column}.admin-crud-actions{width:100%}}
`;
document.head.append(table);

(() => {
  if (!document.body.classList.contains('admin-page')) return;
  const main = document.querySelector('.admin-main');
  if (!main) return;
  if (location.pathname.includes('/posts/trash/')) return;
  const panel = document.createElement('section');
  panel.className = 'admin-crud-panel';
  panel.setAttribute('aria-live', 'polite');
  const slug = location.pathname.split('/').filter(Boolean).at(-1);
  const view = ['friends', 'skills', 'categories', 'tags'].includes(slug) ? slug : new URLSearchParams(location.search).get('manage') || 'posts';
  const allowed = ['posts', 'friends', 'skills', 'categories', 'tags'];
  const active = allowed.includes(view) ? view : 'posts';
  panel.innerHTML = `<header class="admin-crud-head"><div><h2>内容管理</h2><span class="admin-crud-status" id="crud-status">正在读取数据…</span></div><nav class="admin-crud-tabs" aria-label="内容管理">${allowed.map(key => `<a href="/admin/?manage=${key}" class="${key === active ? 'active' : ''}">${({posts:'文章',friends:'友链',skills:'技能',categories:'分类',tags:'标签'})[key]}</a>`).join('')}</nav></header><div id="crud-content"></div>`;
  main.append(panel);
  const content = panel.querySelector('#crud-content');
  const status = panel.querySelector('#crud-status');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  async function api(path, options = {}) {
    const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options, headers: { Accept: 'application/json', ...(options.body ? {'Content-Type':'application/json'} : {}), ...(options.headers || {}) } });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.code !== 0) throw new Error(payload?.message || `请求失败 (${response.status})`);
    return payload.data;
  }
  const button = (label, action, kind = '') => `<button type="button" class="admin-crud-button ${kind}" data-action="${action}">${label}</button>`;
  function showError(error) { status.textContent = error.message || '操作失败'; status.classList.add('admin-crud-error'); }
  function setStatus(message) { status.textContent = message; status.classList.remove('admin-crud-error'); }
  function field(label, name, value = '', type = 'text', wide = false) { return `<label class="${wide ? 'wide' : ''}">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${name === 'enabled' ? (value ? 'checked' : '') : ''}></label>`; }
  function editorForm(kind, item = {}) {
    const isPost = kind === 'posts';
    let fields = '';
    if (isPost) fields = `${field('Slug','slug',item.slug || '')}${field('标题','title',item.title || '')}${field('摘要','summary',item.summary || '')}${field('标签（逗号分隔）','tags',(item.tags || []).join(', '))}${field('定时发布时间（ISO，可留空）','scheduledAt',item.scheduledAt || '')}<label>状态<select name="draft"><option value="true" ${item.draft !== false ? 'selected' : ''}>草稿</option><option value="false" ${item.draft === false ? 'selected' : ''}>发布</option></select></label><label>类型<select name="type"><option value="post">文章</option><option value="note" ${item.type === 'note' ? 'selected' : ''}>手记</option></select></label><label class="wide">Markdown 正文<textarea name="content">${esc(item.content || '')}</textarea></label>`;
    else if (kind === 'friends') fields = `${field('名称','name',item.name || '')}${field('网址','url',item.url || '')}${field('头像 URL','avatar',item.avatar || '')}${field('排序','sortOrder',item.sortOrder ?? 0,'number')}${field('说明','description',item.description || '')}<label>启用<select name="enabled"><option value="true" ${item.enabled !== false ? 'selected' : ''}>是</option><option value="false" ${item.enabled === false ? 'selected' : ''}>否</option></select></label>`;
    else fields = `${field('名称','name',item.name || '')}${field('命令','command',item.command || '')}${field('分类','category',item.category || 'core')}${field('状态','state',item.state || 'ready')}${field('排序','sortOrder',item.sortOrder ?? 0,'number')}<label>启用<select name="enabled"><option value="true" ${item.enabled !== false ? 'selected' : ''}>是</option><option value="false" ${item.enabled === false ? 'selected' : ''}>否</option></select></label><label class="wide">描述<textarea name="description">${esc(item.description || '')}</textarea></label>`;
    content.innerHTML = `<form class="admin-crud-form" id="crud-form">${fields}<div class="actions"><button class="admin-crud-button primary" type="submit">保存</button>${button('取消','cancel')}</div></form>`;
    const form = content.querySelector('form');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const raw = Object.fromEntries(new FormData(form));
      const payload = isPost ? { ...raw, tags: raw.tags.split(',').map(tag => tag.trim()).filter(Boolean), draft: raw.draft === 'true', scheduledAt: raw.scheduledAt || null, type: raw.type } : { ...raw, sortOrder: Number(raw.sortOrder || 0), enabled: raw.enabled === 'true' };
      try {
        await api(isPost ? `/api/v1/admin/posts${item.slug ? `/${encodeURIComponent(item.slug)}` : ''}` : `/api/v1/admin/${kind}${item.id ? `/${item.id}` : ''}`, { method: item.id || item.slug ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
        setStatus('保存成功'); await load();
      } catch (error) { showError(error); }
    });
  }
  async function load() {
    content.replaceChildren(); setStatus('正在读取数据…');
    try {
      if (active === 'categories' || active === 'tags') {
        const result = await api('/api/v1/admin/posts?type=all&page_size=100');
        const terms = new Map();
        for (const post of result.items) for (const tag of post.tags || []) terms.set(tag, (terms.get(tag) || 0) + 1);
        content.innerHTML = `<p class="admin-crud-message">${active === 'categories' ? '分类' : '标签'}由文章标签汇总而来。可在此批量重命名；删除标签请在对应文章中编辑。</p><div class="admin-crud-list">${[...terms].sort((a,b)=>a[0].localeCompare(b[0],'zh-CN')).map(([name,count])=>`<div class="admin-crud-row"><div><strong>${esc(name)}</strong><small>${count} 篇文章</small></div><div class="admin-crud-actions">${button('重命名','rename')}</div></div>`).join('') || '<p class="admin-crud-message">暂无分类或标签</p>'}</div>`;
        content.querySelectorAll('[data-action="rename"]').forEach(buttonEl => buttonEl.addEventListener('click', async event => {
          const oldName = event.currentTarget.closest('.admin-crud-row').querySelector('strong').textContent;
          const next = prompt(`将「${oldName}」重命名为：`, oldName)?.trim(); if (!next || next === oldName) return;
          try { for (const post of result.items.filter(item => (item.tags || []).includes(oldName))) await api(`/api/v1/admin/posts/${encodeURIComponent(post.slug)}`, { method:'PATCH', body:JSON.stringify({tags:[...new Set(post.tags.map(tag => tag === oldName ? next : tag))]}) }); setStatus('标签已更新'); await load(); } catch (error) { showError(error); }
        }));
      } else {
        const endpoint = active === 'posts' ? '/api/v1/admin/posts?status=all&type=all&page_size=100' : `/api/v1/admin/${active}?page_size=100`;
        const result = await api(endpoint);
        const items = result.items || [];
        content.innerHTML = `<div class="admin-crud-head">${button(active === 'posts' ? '新建文章' : active === 'friends' ? '新增友链' : '新增技能','create','primary')}</div><div class="admin-crud-list">${items.map(item => {
          const title = active === 'posts' ? item.title : item.name;
          const detail = active === 'posts' ? `${item.slug} · ${(item.tags || []).join(', ')} · ${item.draft ? '草稿' : item.deletedAt ? '回收站' : '已发布'}` : active === 'friends' ? item.url : `${item.command} · ${item.category} · ${item.enabled ? '启用' : '停用'}`;
          const id = active === 'posts' ? item.slug : item.id;
          return `<div class="admin-crud-row"><div><strong>${esc(title)}</strong><small>${esc(detail)}</small></div><div class="admin-crud-actions">${button('编辑',`edit:${encodeURIComponent(id)}`)}${active === 'posts' ? button('移入回收站',`delete:${encodeURIComponent(id)}`,'danger') : button('删除',`delete:${id}`,'danger')}</div></div>`;
        }).join('') || '<p class="admin-crud-message">暂无记录。</p>'}</div>`;
        content.querySelector('[data-action="create"]')?.addEventListener('click', () => editorForm(active));
        content.querySelectorAll('[data-action^="edit:"]').forEach(el => el.addEventListener('click', async () => {
          const id = decodeURIComponent(el.dataset.action.slice(5));
          try { const item = await api(active === 'posts' ? `/api/v1/admin/posts/${encodeURIComponent(id)}` : `/api/v1/admin/${active}/${id}`); editorForm(active, item); } catch (error) { showError(error); }
        }));
        content.querySelectorAll('[data-action^="delete:"]').forEach(el => el.addEventListener('click', async () => {
          const id = decodeURIComponent(el.dataset.action.slice(7));
          if (!confirm('确定执行此操作？')) return;
          try { await api(active === 'posts' ? `/api/v1/admin/posts/${encodeURIComponent(id)}` : `/api/v1/admin/${active}/${id}`, { method:'DELETE' }); setStatus('操作成功'); await load(); } catch (error) { showError(error); }
        }));
      }
      if (!status.classList.contains('admin-crud-error')) setStatus(`${active === 'posts' ? '文章' : active === 'friends' ? '友链' : active === 'skills' ? '技能' : '标签'}数据已同步`);
    } catch (error) { showError(error); content.innerHTML = '<p class="admin-crud-message admin-crud-error">无法读取数据。请确认已登录并应用数据库迁移。</p>'; }
  }
  content.addEventListener('click', event => { if (event.target.closest('[data-action="cancel"]')) load(); });
  load();
})();
