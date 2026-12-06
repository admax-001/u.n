(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const toast = message => {
    const el = $('admin-toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('visible');
    clearTimeout(window.__adminToastTimer);
    window.__adminToastTimer = setTimeout(() => el.classList.remove('visible'), 2600);
  };
  const sidebar = $('admin-sidebar');
  const backdrop = $('admin-backdrop');
  const menuButton = $('admin-mobile-menu');
  const collapseButton = $('admin-collapse');
  function closeDrawer() {
    sidebar?.classList.remove('admin-mobile-open');
    if (backdrop) backdrop.hidden = true;
    menuButton?.focus();
  }
  menuButton?.addEventListener('click', () => {
    sidebar.classList.add('admin-mobile-open');
    if (backdrop) backdrop.hidden = false;
    sidebar.querySelector('a[aria-current="page"]')?.focus();
  });
  backdrop?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && sidebar?.classList.contains('admin-mobile-open')) closeDrawer(); });
  collapseButton?.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('admin-sidebar-collapsed');
    try { localStorage.setItem('canvas-admin-sidebar-collapsed', collapsed ? '1' : '0'); } catch (_) {}
    collapseButton.setAttribute('aria-label', collapsed ? '展开侧边栏' : '折叠侧边栏');
  });
  try {
    if (localStorage.getItem('canvas-admin-sidebar-collapsed') === '1' && matchMedia('(min-width: 761px)').matches) document.body.classList.add('admin-sidebar-collapsed');
  } catch (_) {}
  window.addEventListener('resize', () => { if (innerWidth > 760 && sidebar?.classList.contains('admin-mobile-open')) closeDrawer(); });
  const search = $('module-search');
  if (search) {
    const rows = [...document.querySelectorAll('[data-search]')];
    const empty = $('no-results');
    const list = $('module-list');
    search.addEventListener('input', () => {
      const query = search.value.trim().toLocaleLowerCase();
      let visible = 0;
      for (const row of rows) {
        const match = row.dataset.search.includes(query);
        row.hidden = !match;
        if (match) visible++;
      }
      if (empty) empty.hidden = visible !== 0;
      if (list && rows.length) list.hidden = visible === 0;
    });
  }
})();
