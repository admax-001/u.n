'use strict';

(() => {
  const mount = () => {
    if (document.getElementById('site-announcement')) return;
    fetch('/api/v1/announcement', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(response => response.json().then(payload => ({ response, payload })))
      .then(({ response, payload }) => {
        const announcement = payload?.data;
        if (!response.ok || payload?.code !== 0 || !announcement?.enabled || typeof announcement.text !== 'string' || !announcement.text.trim()) return;
        const banner = document.createElement('aside');
        banner.id = 'site-announcement';
        banner.setAttribute('role', 'status');
        banner.className = 'site-announcement';
        const text = document.createElement('p');
        text.textContent = announcement.text;
        const close = document.createElement('button');
        close.type = 'button';
        close.setAttribute('aria-label', '关闭公告');
        close.textContent = '×';
        close.addEventListener('click', () => banner.remove());
        banner.append(text, close);
        document.body.prepend(banner);
      })
      .catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
