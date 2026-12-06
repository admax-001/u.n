'use strict';

(async function () {
  try {
    const response = await fetch('/api/v1/settings', { cache: 'no-store', headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok || payload?.code !== 0 || !payload.data) return;
    const settings = payload.data;
    const root = document.documentElement;
    if (/^#[0-9a-f]{6}$/i.test(settings.theme_ink || '')) root.style.setProperty('--ink', settings.theme_ink);
    if (/^#[0-9a-f]{6}$/i.test(settings.theme_blue || '')) root.style.setProperty('--blue', settings.theme_blue);
    if (/^#[0-9a-f]{6}$/i.test(settings.theme_paper || '')) root.style.setProperty('--paper', settings.theme_paper);
    if (typeof settings.site_description === 'string') {
      document.querySelector('meta[name="description"]')?.setAttribute('content', settings.site_description);
    }
    if (typeof settings.site_title === 'string' && settings.site_title) {
      document.querySelectorAll('.brand').forEach(brand => {
        const label = brand.children[1];
        const text = label && [...label.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
        if (text) text.nodeValue = settings.site_title;
      });
    }
  } catch (_) {
    // The static site remains usable if optional site settings are unavailable.
  }
})();
