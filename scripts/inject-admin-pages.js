'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const postsPath = path.join(out, 'admin', 'index.html');
if (!fs.existsSync(postsPath)) throw new Error('dist/admin/index.html missing; run scripts/inject-admin.js first.');
const dashboard = fs.readFileSync(postsPath, 'utf8');
const match = dashboard.match(/<script type="application\/json" id="admin-post-data">([\s\S]*?)<\/script>/);
if (!match) throw new Error('Could not find generated admin post data.');
const posts = JSON.parse(match[1]);
const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[ch]);
const modules = [
  { id:'posts', title:'文章', icon:'▤', description:'查看站点中构建发布的 Markdown 文章。', available:true },
  { id:'pages', title:'页面', icon:'▧', description:'管理 D1 中的独立页面内容。', available:true },
  { id:'comments', title:'评论', icon:'▱', description:'查看、审核和清理评论记录。', available:true },
  { id:'media', title:'媒体库', icon:'▧', description:'管理外部 HTTPS 媒体资源元数据；文件本身保存在外部存储。', available:true },
  { id:'categories', title:'分类', icon:'▦', description:'分类由文章 frontmatter 标签汇总生成；可在文章编辑器中调整标签。', available:true },
  { id:'tags', title:'标签', icon:'#', description:'标签由文章 frontmatter 生成；要修改请编辑对应文章。', available:true },
  { id:'users', title:'用户', icon:'♙', description:'管理拥有后台访问权限的管理员账户。', available:true },
  { id:'appearance', title:'外观', icon:'◐', description:'调整站点主题颜色。', available:true },
  { id:'plugins', title:'插件', icon:'⊞', description:'启用或停用项目内置功能组件。', available:true },
  { id:'tools', title:'工具', icon:'⌘', description:'检查服务状态并导出站点数据。', available:true },
  { id:'settings', title:'设置', icon:'⚙', description:'管理公开站点名称与描述。', available:true },
  { id:'maintenance', title:'维护', icon:'⌁', description:'查看 D1 状态并清理过期统计记录。', available:true }
];
const navGroups = [
  { title:'内容管理', ids:['dashboard','posts','pages','comments','media','categories','tags'] },
  { title:'用户与界面', ids:['users','appearance'] },
  { title:'扩展与系统', ids:['plugins','tools','settings','maintenance'] }
];
const byId = Object.fromEntries(modules.map(item => [item.id, item]));
function routeLink(id) { return id === 'dashboard' ? '/admin/' : `/admin/${id}/`; }
function makeNav(active) {
  return navGroups.map(group => `<div class="admin-nav-group"><div class="admin-nav-group-title">${esc(group.title)}</div>${group.ids.map(id => {
    const item = id === 'dashboard' ? { title:'仪表盘', icon:'▦' } : byId[id];
    return `<a class="admin-nav-link ${id === active ? 'active' : ''}" href="${routeLink(id)}" ${id === active ? 'aria-current="page"' : ''}><span class="admin-nav-icon" aria-hidden="true">${item.icon}</span><span>${esc(item.title)}</span></a>`;
  }).join('')}</div>`).join('');
}
function commonHead(title, active, body) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#ffffff"><title>${esc(title)} · Canvas 管理</title><link rel="stylesheet" href="/assets/site.css"><script defer src="/assets/admin-pages.js"></script></head><body class="admin-page admin-module-page"><aside class="admin-sidebar" id="admin-sidebar"><a href="/" class="admin-brand"><span class="admin-logo">c</span><strong>Canvas<span>.</span></strong></a><button class="admin-collapse" id="admin-collapse" aria-label="折叠侧边栏" title="折叠侧边栏">‹</button><nav class="admin-nav" aria-label="后台导航">${makeNav(active)}</nav><div class="admin-side-bottom"><a href="/" class="admin-nav-link"><span class="admin-nav-icon">↗</span><span>查看博客</span></a><div class="admin-side-status"><i></i><span>静态站点运行中</span></div></div></aside><div class="admin-main-wrap"><header class="admin-mobile-head"><button id="admin-mobile-menu" aria-label="打开导航">☰</button><a href="/" class="admin-brand"><span class="admin-logo">c</span><strong>Canvas<span>.</span></strong></a><a href="/" aria-label="查看博客">↗</a></header><main class="admin-main"><div class="admin-module-header"><div><div class="admin-breadcrumb"><a href="/admin/">管理中心</a> <span>/</span> ${esc(title)}</div><h1>${esc(title)}</h1></div><a class="admin-module-back" href="/admin/">返回仪表盘</a></div>${body}</main></div><div class="admin-mobile-backdrop" id="admin-backdrop" hidden></div><div class="admin-toast" id="admin-toast" role="status" aria-live="polite"></div></body></html>`;
}
function postRows(list) {
  if (!list.length) return '<div class="admin-module-empty"><strong>没有找到文章</strong><span>尝试修改关键词，或创建一篇新文章。</span></div>';
  return `<div class="admin-table-wrap"><table class="admin-data-table"><thead><tr><th>标题</th><th>标签</th><th>发布日期</th><th>状态</th><th>操作</th></tr></thead><tbody>${list.map(post => `<tr data-search="${esc([post.title,post.summary,...(post.tags||[])].join(' ').toLowerCase())}"><td><strong>${esc(post.title)}</strong><small>${esc(post.summary||'无摘要')}</small></td><td>${(post.tags||[]).map(tag=>`<span class="admin-chip">${esc(tag)}</span>`).join(' ')||'—'}</td><td>${esc(post.date||'—')}</td><td><span class="admin-state">静态发布</span></td><td><a class="admin-row-action" href="/editor/?post=${encodeURIComponent(post.id)}">在编辑器中打开</a></td></tr>`).join('')}</tbody></table></div>`;
}
function postsBody() {
  return `<div class="admin-module-toolbar"><label class="admin-module-search"><span aria-hidden="true">⌕</span><input id="module-search" type="search" placeholder="搜索标题、摘要或标签" aria-label="搜索文章"></label><span class="admin-result-count">${posts.length} 篇文章</span><a class="admin-module-primary" href="/editor/">＋ 写文章</a></div><p class="admin-module-note">列表来自本次静态构建的文章数据。发布与编辑通过现有 Markdown 编辑器完成；文章状态为静态发布状态。</p><div id="module-list">${postRows(posts)}</div><div id="no-results" class="admin-module-empty" hidden><strong>没有匹配结果</strong><span>试试其它搜索关键词。</span></div>`;
}
function termsBody(kind) {
  const counts = new Map();
  for (const post of posts) for (const value of post.tags || []) counts.set(value, (counts.get(value)||0)+1);
  const terms = [...counts.entries()].sort((a,b)=>a[0].localeCompare(b[0],'zh-CN'));
  return `<div class="admin-module-toolbar"><label class="admin-module-search"><span aria-hidden="true">⌕</span><input id="module-search" type="search" placeholder="搜索${kind}" aria-label="搜索${kind}"></label><span class="admin-result-count">${terms.length} 个${kind}</span></div><p class="admin-module-note">${esc(byId[kind === '分类' ? 'categories' : 'tags'].description)}</p>${terms.length ? `<div class="admin-table-wrap"><table class="admin-data-table"><thead><tr><th>${kind}名称</th><th>关联文章数</th><th>操作</th></tr></thead><tbody>${terms.map(([name,count])=>`<tr data-search="${esc(name.toLowerCase())}"><td><strong>${esc(name)}</strong></td><td>${count}</td><td><a class="admin-row-action" href="/#all-posts">查看文章</a></td></tr>`).join('')}</tbody></table></div>` : '<div class="admin-module-empty"><strong>暂无标签数据</strong><span>文章中添加标签后会在这里汇总显示。</span></div>'}`;
}
function unavailableBody(item) {
  return `<section class="admin-unavailable"><div class="admin-unavailable-icon" aria-hidden="true">${item.icon}</div><span class="admin-unavailable-label">当前项目能力说明</span><h2>${esc(item.title)}模块尚未接入</h2><p>${esc(item.description)}</p><a class="admin-module-primary" href="/admin/">返回仪表盘</a></section>`;
}
function pageBody(item) {
  if (item.id === 'posts') return postsBody();
  if (item.id === 'categories' || item.id === 'tags') return termsBody(item.title);
  return unavailableBody(item);
}
for (const item of modules) {
  const dir = path.join(out, 'admin', item.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), commonHead(item.title, item.id, pageBody(item)));
}
// Give every dashboard navigation item a real, truthful route instead of a placeholder click handler.
const dashboardPath = path.join(out, 'admin', 'index.html');
let updatedDashboard = fs.readFileSync(dashboardPath, 'utf8');
updatedDashboard = updatedDashboard.replace(/<nav class="admin-nav" aria-label="后台导航">[\s\S]*?<\/nav>/, `<nav class="admin-nav" aria-label="后台导航">${makeNav('dashboard')}</nav>`);
updatedDashboard = updatedDashboard.replace(/<button data-module="分类">管理<\/button>/g, '<a href="/admin/categories/">管理</a>');
updatedDashboard = updatedDashboard.replace(/<button data-module="标签">管理<\/button>/g, '<a href="/admin/tags/">管理</a>');
updatedDashboard = updatedDashboard.replace(/<button data-module="评论">查看评论<\/button>/g, '<a href="/admin/comments/">查看评论</a>');
updatedDashboard = updatedDashboard.replace(/<button data-module="评论">管理<\/button>/g, '<a href="/admin/comments/">管理</a>');
fs.writeFileSync(dashboardPath, updatedDashboard);
const css = `\n.admin-nav-group{display:grid;gap:3px}.admin-nav-group-title{padding:9px 10px 3px;color:#a0a5ac;font-size:9px;letter-spacing:.04em}.admin-module-page .admin-nav{gap:9px;margin-top:22px}.admin-module-header{display:flex;align-items:flex-end;justify-content:space-between;margin:3px 0 23px}.admin-module-header h1{margin:0;font-size:24px;font-weight:580;letter-spacing:-.04em}.admin-module-header .admin-breadcrumb{margin-bottom:9px}.admin-module-back{font-size:10px;color:#727a84;border:1px solid #e8eaed;border-radius:5px;padding:8px 11px}.admin-module-toolbar{display:flex;align-items:center;gap:11px;margin:0 0 12px}.admin-module-search{height:36px;width:min(380px,100%);display:flex;align-items:center;gap:8px;border:1px solid #e7e9ed;border-radius:6px;padding:0 10px;color:#9299a2}.admin-module-search:focus-within{border-color:#a9bfdc;box-shadow:0 0 0 3px #eff5fb}.admin-module-search input{border:0;outline:0;min-width:0;width:100%;font-size:11px;background:transparent;color:#333}.admin-result-count{font-size:10px;color:#9299a2;white-space:nowrap}.admin-module-primary{margin-left:auto;display:inline-flex;align-items:center;justify-content:center;min-height:34px;padding:0 12px;border:1px solid #292c31;border-radius:5px;background:#292c31;color:#fff;font-size:10px;white-space:nowrap}.admin-module-primary:hover{background:#41454b}.admin-module-note{font-size:10px;color:#9299a2;line-height:1.6;margin:0 0 13px}.admin-table-wrap{overflow:auto;border:1px solid #e9eaec;border-radius:6px;background:#fff}.admin-data-table{border-collapse:collapse;width:100%;min-width:680px;text-align:left}.admin-data-table th{height:39px;background:#fafbfc;color:#858c95;font-weight:500;font-size:10px;padding:0 13px;border-bottom:1px solid #e9eaec;white-space:nowrap}.admin-data-table td{padding:12px 13px;border-bottom:1px solid #f0f1f3;color:#69717b;font-size:10px;vertical-align:middle}.admin-data-table tr:last-child td{border-bottom:0}.admin-data-table td strong{display:block;color:#353a41;font-weight:550;font-size:11px}.admin-data-table td small{display:block;color:#a0a5ac;margin-top:4px;max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.admin-chip{display:inline-block;margin:2px 3px 2px 0;background:#f2f4f6;border-radius:10px;padding:3px 7px;color:#737b84;font-size:9px}.admin-state{color:#638a72;background:#eef6f0;border-radius:10px;padding:4px 8px;white-space:nowrap}.admin-row-action{color:#657f9f;white-space:nowrap}.admin-row-action:hover{text-decoration:underline}.admin-module-empty{min-height:150px;display:grid;align-content:center;justify-items:center;gap:8px;color:#969da5;font-size:10px}.admin-module-empty strong{font-size:12px;color:#666e78;font-weight:550}.admin-module-empty[hidden]{display:none}.admin-unavailable{min-height:300px;border:1px solid #eceef0;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;background:#fff}.admin-unavailable-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:12px;background:#f2f4f6;color:#78818b;font-size:22px;margin-bottom:16px}.admin-unavailable-label{font-size:9px;color:#98a0a8;letter-spacing:.04em}.admin-unavailable h2{font-size:17px;font-weight:550;margin:8px 0}.admin-unavailable p{max-width:420px;color:#858d97;font-size:11px;line-height:1.8;margin:0 0 17px}.admin-unavailable .admin-module-primary{margin:0}.admin-module-page .admin-mobile-head{background:#fff}@media(max-width:760px){.admin-module-header{margin-top:0}.admin-module-toolbar{flex-wrap:wrap}.admin-module-search{flex:1 1 100%;height:42px}.admin-module-primary{min-height:40px}.admin-result-count{margin-right:auto}.admin-table-wrap{border:0;overflow:visible}.admin-data-table{min-width:0}.admin-data-table thead{display:none}.admin-data-table,.admin-data-table tbody,.admin-data-table tr,.admin-data-table td{display:block;width:100%}.admin-data-table tr{border:1px solid #e9eaec;border-radius:6px;margin-bottom:9px;padding:8px 10px}.admin-data-table td{border:0;padding:6px 3px}.admin-data-table td:first-child{padding-top:8px}.admin-data-table td small{white-space:normal}.admin-module-back{min-height:36px;display:flex;align-items:center}.admin-unavailable{min-height:250px}}@media(prefers-reduced-motion:reduce){.admin-module-page *,.admin-module-page *:before,.admin-module-page *:after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}\n`;
fs.appendFileSync(path.join(out, 'assets', 'site.css'), css);
fs.copyFileSync(path.join(root, 'src', 'admin-pages.js'), path.join(out, 'assets', 'admin-pages.js'));
