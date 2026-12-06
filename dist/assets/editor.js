(function () {
  'use strict';
  const dataNode = document.getElementById('editor-post-data');
  if (!dataNode) return;
  const posts = JSON.parse(dataNode.textContent);
  const $ = id => document.getElementById(id);
  const fields = { title: $('post-title'), slug: $('post-slug'), date: $('post-date'), summary: $('post-summary'), tags: $('post-tags'), markdown: $('markdown-body') };
  const picker = $('post-picker');
  const preview = $('markdown-preview');
  const draftKey = 'canvas-editor-draft-v1';
  let activePost = null;
  let authenticated = false;
  let slugTouched = false;
  let toastTimer;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function showToast(message) {
    const toast = $('editor-toast'); toast.textContent = message; toast.classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
  }
  function slugify(value) { return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80); }
  function inline(text) {
    let out = escapeHtml(text);
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>');
    return out;
  }
  function markdownToHtml(source) {
    const blocks = source.split(/\n\s*\n/); const html = [];
    for (const raw of blocks) {
      const block = raw.trim(); if (!block) continue;
      if (/^```/.test(block)) { const code = block.replace(/^```[^\n]*\n?/, '').replace(/\n?```$/, ''); html.push(`<pre><code>${escapeHtml(code)}</code></pre>`); continue; }
      const heading = block.match(/^(#{1,3})\s+(.+)$/);
      if (heading) { const level = heading[1].length; html.push(`<h${level}>${inline(heading[2])}</h${level}>`); continue; }
      if (/^[-*]\s/m.test(block)) { html.push(`<ul>${block.split('\n').map(line => line.match(/^[-*]\s+(.+)/)).filter(Boolean).map(match => `<li>${inline(match[1])}</li>`).join('')}</ul>`); continue; }
      if (/^\d+\.\s/m.test(block)) { html.push(`<ol>${block.split('\n').map(line => line.match(/^\d+\.\s+(.+)/)).filter(Boolean).map(match => `<li>${inline(match[1])}</li>`).join('')}</ol>`); continue; }
      if (/^>\s?/.test(block)) { html.push(`<blockquote>${inline(block.replace(/^>\s?/gm, ''))}</blockquote>`); continue; }
      html.push(`<p>${inline(block).replace(/\n/g, '<br>')}</p>`);
    }
    return html.join('\n') || '<p class="preview-empty">预览会显示在这里。</p>';
  }
  function collect() {
    return { title: fields.title.value.trim(), slug: fields.slug.value.trim(), date: fields.date.value, summary: fields.summary.value.trim(), tags: fields.tags.value.split(/[,，]/).map(tag => tag.trim()).filter(Boolean), markdown: fields.markdown.value };
  }
  function renderPreview() { preview.innerHTML = markdownToHtml(fields.markdown.value); }
  function saveDraft(showMessage) {
    const draft = { ...collect(), activePost, savedAt: new Date().toISOString() };
    try { localStorage.setItem(draftKey, JSON.stringify(draft)); $('draft-status').textContent = `草稿已保存 · ${new Date().toLocaleTimeString()}`; if (showMessage) showToast('草稿已保存在本机浏览器'); }
    catch (_) { if (showMessage) showToast('浏览器无法保存草稿，请检查本机存储设置'); }
  }
  function loadDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (!draft || !draft.savedAt) return false;
      Object.entries(fields).forEach(([key, field]) => { if (typeof draft[key] === 'string') field.value = draft[key]; });
      activePost = draft.activePost || null;
      $('editor-heading').textContent = activePost ? '编辑草稿' : '新建草稿';
      picker.value = activePost || '';
      slugTouched = true;
      return true;
    } catch (_) { return false; }
  }
  function loadPost(id) {
    const post = posts.find(item => item.id === id);
    if (!post) { newPost(false); return; }
    activePost = post.id; slugTouched = true;
    fields.title.value = post.title; fields.slug.value = post.id; fields.date.value = post.date;
    fields.summary.value = post.summary; fields.tags.value = (post.tags || []).join(', '); fields.markdown.value = post.body || '';
    picker.value = post.id; $('editor-heading').textContent = '编辑文章'; renderPreview(); saveDraft(false);
  }
  function newPost(clear = true) {
    activePost = null; slugTouched = false;
    fields.title.value = ''; fields.slug.value = ''; fields.date.value = new Date().toISOString().slice(0, 10);
    fields.summary.value = ''; fields.tags.value = ''; fields.markdown.value = '';
    picker.value = ''; $('editor-heading').textContent = '新建文章'; renderPreview();
    if (clear) { try { localStorage.removeItem(draftKey); } catch (_) {} }
  }
  function updateAuthState() {
    $('publish').textContent = authenticated ? '发布到博客' : '登录并发布';
    $('logout').hidden = !authenticated;
  }
  async function checkSession() {
    try {
      const response = await fetch('/api/editor/session', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const result = await response.json(); authenticated = response.ok && result.authenticated === true;
    } catch (_) { authenticated = false; }
    updateAuthState();
  }
  async function publishPost(password) {
    const post = collect();
    if (!post.title || !post.slug || !post.date || !post.summary || !post.markdown.trim() || !post.tags.length) { showToast('请填写标题、路径、日期、摘要、标签和正文'); return false; }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+){0,11}$/.test(post.slug)) { showToast('文章路径请使用小写英文、数字和连字符'); return false; }
    if (post.tags.length > 12) { showToast('标签最多 12 个'); return false; }
    $('publish').disabled = true; $('publish').textContent = '正在发布…';
    try {
      if (password) {
        const loginResponse = await fetch('/api/editor/session', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ password }) });
        const login = await loginResponse.json().catch(() => ({}));
        if (!loginResponse.ok) throw new Error(login.error || '管理员登录失败');
        authenticated = true; updateAuthState();
      }
      const response = await fetch('/api/editor/posts', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(post) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `发布失败 (${response.status})`);
      try { localStorage.removeItem(draftKey); } catch (_) {}
      showToast(result.message || '已提交到 GitHub');
      if (!posts.some(item => item.id === post.slug)) {
        const option = document.createElement('option'); option.value = post.slug; option.textContent = post.title; picker.appendChild(option);
        posts.push({ ...post, id: post.slug, body: post.markdown });
      }
      activePost = post.slug; picker.value = post.slug; $('editor-heading').textContent = '已发布';
      return true;
    } catch (error) { showToast(error.message || '发布失败'); return false; }
    finally { $('publish').disabled = false; updateAuthState(); }
  }
  fields.title.addEventListener('input', () => { if (!slugTouched && !activePost) fields.slug.value = slugify(fields.title.value); });
  fields.slug.addEventListener('input', () => { slugTouched = true; fields.slug.value = fields.slug.value.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/--+/g, '-'); });
  Object.values(fields).forEach(field => field.addEventListener('input', () => { renderPreview(); saveDraft(false); }));
  $('markdown-body').addEventListener('scroll', () => { const max = fields.markdown.scrollHeight - fields.markdown.clientHeight; const ratio = max > 0 ? fields.markdown.scrollTop / max : 0; preview.scrollTop = ratio * (preview.scrollHeight - preview.clientHeight); });
  picker.addEventListener('change', () => picker.value ? loadPost(picker.value) : newPost());
  $('new-post').addEventListener('click', () => newPost());
  $('save-draft').addEventListener('click', () => saveDraft(true));
  $('publish').addEventListener('click', async () => {
    if (authenticated) { await publishPost(); return; }
    $('login-error').textContent = ''; $('editor-password').value = ''; $('login-modal').hidden = false; $('editor-password').focus();
  });
  $('login-close').addEventListener('click', () => { $('login-modal').hidden = true; });
  $('login-modal').addEventListener('click', event => { if (event.target === $('login-modal')) $('login-modal').hidden = true; });
  $('login-form').addEventListener('submit', async event => {
    event.preventDefault(); const password = $('editor-password').value;
    const ok = await publishPost(password);
    if (ok || authenticated) { $('login-modal').hidden = true; $('editor-password').value = ''; }
    else $('login-error').textContent = '登录或发布失败，请检查密码和服务配置。';
  });
  $('logout').addEventListener('click', async () => {
    try { await fetch('/api/editor/session', { method: 'DELETE', credentials: 'same-origin' }); } catch (_) {}
    authenticated = false; updateAuthState(); showToast('本地编辑状态已退出');
  });
  document.querySelectorAll('[data-insert]').forEach(button => button.addEventListener('click', () => {
    const text = button.dataset.insert; const start = fields.markdown.selectionStart; const end = fields.markdown.selectionEnd;
    fields.markdown.setRangeText(text, start, end, 'select'); fields.markdown.focus(); renderPreview(); saveDraft(false);
  }));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') $('login-modal').hidden = true; });
  const restored = loadDraft();
  if (!restored) newPost(false); else renderPreview();
  checkSession();
  setInterval(() => saveDraft(false), 15_000);
})();
