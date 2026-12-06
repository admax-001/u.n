'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const adminRoot = path.join(out, 'admin');
const assets = path.join(out, 'assets');
fs.copyFileSync(path.join(root, 'src', 'admin-resources.js'), path.join(assets, 'admin-resources.js'));
fs.copyFileSync(path.join(root, 'src', 'admin-system.js'), path.join(assets, 'admin-system.js'));
fs.copyFileSync(path.join(root, 'src', 'site-config.js'), path.join(assets, 'site-config.js'));
fs.copyFileSync(path.join(root, 'src', 'editor-media.js'), path.join(assets, 'editor-media.js'));
fs.copyFileSync(path.join(root, 'src', 'markdown-renderer.js'), path.join(assets, 'markdown-renderer.js'));

// inject-admin-pages.js currently generates the standard module pages, but not
// every resource route (notably readers and projects). Reuse the generated
// pages shell so every resource still gets the admin layout and shared assets.
const template = path.join(adminRoot, 'pages', 'index.html');
if (!fs.existsSync(template)) throw new Error('dist/admin/pages/index.html missing; run scripts/inject-admin-pages.js first.');

for (const name of ['pages', 'comments', 'media', 'readers', 'projects']) {
  const directory = path.join(adminRoot, name);
  const file = path.join(directory, 'index.html');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(directory, { recursive: true });
    fs.copyFileSync(template, file);
  }
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<section class="admin-unavailable">[\s\S]*?<\/section>/, '');
  const scriptTag = '<script src="/assets/admin-resources.js" defer></script>';
  if (!html.includes(scriptTag)) html = html.replace('</body>', `${scriptTag}</body>`);
  fs.writeFileSync(file, html);
}

for (const name of ['users', 'appearance', 'plugins', 'tools', 'settings', 'maintenance']) {
  const file = path.join(adminRoot, name, 'index.html');
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<section class="admin-unavailable">[\s\S]*?<\/section>/, '');
  const scriptTag = '<script src="/assets/admin-system.js" defer></script>';
  if (!html.includes(scriptTag)) html = html.replace('</body>', `${scriptTag}</body>`);
  fs.writeFileSync(file, html);
}

function injectSiteConfig(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) injectSiteConfig(target);
    else if (entry.isFile() && entry.name.endsWith('.html')) {
      let html = fs.readFileSync(target, 'utf8');
      const tag = '<script src="/assets/site-config.js" defer></script>';
      if (!html.includes(tag)) html = html.replace('</head>', `${tag}</head>`);
      fs.writeFileSync(target, html);
    }
  }
}
injectSiteConfig(out);

const editorPage = path.join(out, 'editor', 'index.html');
if (fs.existsSync(editorPage)) {
  let html = fs.readFileSync(editorPage, 'utf8');
  const editorScript = '<script src="/assets/editor.js" defer></script>';
  const rendererScript = '<script src="/assets/markdown-renderer.js" defer></script>';
  const mediaScript = '<script src="/assets/editor-media.js" defer></script>';
  if (!html.includes(rendererScript)) html = html.replace(editorScript, `${rendererScript}${editorScript}`);
  if (!html.includes(mediaScript)) html = html.replace(editorScript, `${editorScript}${mediaScript}`);
  fs.writeFileSync(editorPage, html);
}

const navPath = path.join(adminRoot, 'index.html');
if (fs.existsSync(navPath)) {
  let html = fs.readFileSync(navPath, 'utf8');
  const nav = html.match(/<nav class="admin-nav" aria-label="后台导航">([\s\S]*?)<\/nav>/);
  if (nav) {
    const extras = [['projects','项目','▧'],['readers','读者','♙']]
      .filter(([id]) => !nav[1].includes(`/admin/${id}/`))
      .map(([id,title,icon]) => `<a class="admin-nav-link" href="/admin/${id}/"><span class="admin-nav-icon" aria-hidden="true">${icon}</span><span>${title}</span></a>`).join('');
    html = html.replace(nav[0], nav[0].replace('</nav>', `${extras}</nav>`));
  }
  fs.writeFileSync(navPath, html);
}
