'use strict';

(function () {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
  const markdown = window.CanvasMarkdown?.render;

  const slugNode = document.getElementById('dynamic-post');
  if (!slugNode) return;
  let parsed;
  try { parsed = JSON.parse(slugNode.textContent); } catch (_) { return; }
  if (!parsed?.slug) return;

  fetch(`/api/v1/posts/${encodeURIComponent(parsed.slug)}`, { cache: 'no-store', headers: { Accept: 'application/json' } })
    .then(response => response.json().then(payload => ({ response, payload })))
    .then(({ response, payload }) => {
      if (!response.ok || payload?.code !== 0 || !payload.data) return;
      const post = payload.data;
      const title = document.querySelector('h1');
      if (title) title.textContent = post.title;
      const summary = document.querySelector('.article-body > p');
      if (summary) summary.textContent = post.summary || '';
      const dateMeta = document.querySelector('.article-body > .section-kicker');
      if (dateMeta) dateMeta.textContent = `${post.date || ''}${post.minutes ? ` · ${post.minutes} 分钟阅读` : ''}`;
      const tagsHost = document.querySelector('.article-tags');
      if (tagsHost) {
        tagsHost.replaceChildren();
        for (const tag of post.tags || []) {
          const link = document.createElement('a');
          link.className = 'tag';
          link.href = `/#tag=${encodeURIComponent(tag)}`;
          link.textContent = tag;
          tagsHost.append(link);
        }
      }
      const body = document.querySelector('.article-body article');
      if (body && typeof post.markdown === 'string') {
        if (markdown) body.innerHTML = markdown(post.markdown);
        else body.textContent = post.markdown;
        body.classList.add('markdown-body');
      }
      if (typeof post.title === 'string') document.title = `${post.title} · Canvas`;
      if (typeof post.summary === 'string') document.querySelector('meta[name="description"]')?.setAttribute('content', post.summary);
      document.querySelector('.article-body')?.classList.add('dynamic-content-loaded');
    })
    .catch(() => {});
})();
