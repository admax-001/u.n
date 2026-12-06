'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const adminRoot = path.join(out, 'admin');
if (!fs.existsSync(adminRoot)) throw new Error('dist/admin missing; run admin page generators first.');
fs.copyFileSync(path.join(root, 'src', 'admin-auth.css'), path.join(out, 'assets', 'admin-auth.css'));
fs.copyFileSync(path.join(root, 'src', 'admin-crud.js'), path.join(out, 'assets', 'admin-crud.js'));

for (const file of [
  path.join(adminRoot, 'index.html'),
  path.join(adminRoot, 'posts', 'index.html'),
]) {
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  const scriptTag = '<script src="/assets/admin-crud.js" defer></script>';
  if (!html.includes(scriptTag)) html = html.replace('</body>', `${scriptTag}</body>`);
  fs.writeFileSync(file, html);
}
