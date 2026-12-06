'use strict';
import { json, isSameOrigin, hasEditorSession, readRateLimited } from './_auth.js';
import { featureEnabled } from '../v1/admin/_plugins.js';

const MAX_BODY_BYTES = 60_000;
const MAX_MARKDOWN = 40_000;
const OWNER_REPO = /^[A-Za-z0-9_.-]{1,100}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+){0,11}$/;
const clean = (value, max) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max) : '';
function base64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function yamlQuote(value) { return JSON.stringify(value); }
function makeMarkdown(post) {
  const tags = post.tags.map(yamlQuote).join(', ');
  return `---\ntitle: ${yamlQuote(post.title)}\ndate: ${post.date}\ntags: [${tags}]\nsummary: ${yamlQuote(post.summary)}\n---\n\n${post.markdown.trim()}\n`;
}
async function githubRequest(url, token, options = {}) {
  return fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', ...options.headers } });
}
export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) return json({ error: '只接受本站同源请求。' }, 403);
  try {
    if (!await featureEnabled(env, 'markdown-editor')) return json({ error: 'Markdown 编辑器已由管理员停用。' }, 503);
  } catch (_) {
    return json({ error: '编辑器功能状态不可用，请检查 D1 绑定和迁移。' }, 503);
  }
  if (!await hasEditorSession(request, env)) return json({ error: '编辑器登录已过期，请重新登录。' }, 401);
  if (readRateLimited(request, 'editor-save', 20)) return json({ error: '保存过于频繁，请稍后重试。' }, 429);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json({ error: '请求必须使用 application/json。' }, 415);
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY_BYTES) return json({ error: '文章内容过大。' }, 413);
  let body;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: '文章内容过大。' }, 413);
    body = JSON.parse(raw);
  } catch (_) { return json({ error: '请求 JSON 格式无效。' }, 400); }
  const title = clean(body?.title, 180);
  const slug = clean(body?.slug, 80).toLowerCase();
  const date = clean(body?.date, 10);
  const summary = clean(body?.summary, 400);
  const markdown = typeof body?.markdown === 'string' ? body.markdown.replace(/\r/g, '').trim() : '';
  const tags = Array.isArray(body?.tags) ? [...new Set(body.tags.map(tag => clean(tag, 40)).filter(Boolean))].slice(0, 12) : [];
  if (!title || !summary || !markdown) return json({ error: '标题、摘要和正文均不能为空。' }, 400);
  if (!SLUG_RE.test(slug)) return json({ error: '文章路径仅支持小写英文字母、数字和连字符（例如 my-new-post）。' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return json({ error: '日期格式应为 YYYY-MM-DD。' }, 400);
  if (new TextEncoder().encode(markdown).byteLength > MAX_MARKDOWN) return json({ error: '正文不能超过 40 KB。' }, 413);
  if (!tags.length) return json({ error: '至少添加一个标签。' }, 400);
  if (!env.GITHUB_TOKEN || !env.GITHUB_OWNER || !env.GITHUB_REPO) return json({ error: '发布尚未配置 GitHub Token、Owner 和 Repo。' }, 503);
  if (!OWNER_REPO.test(env.GITHUB_OWNER) || !OWNER_REPO.test(env.GITHUB_REPO)) return json({ error: 'GitHub 仓库配置无效。' }, 503);
  const branch = clean(env.GITHUB_BRANCH || 'main', 100);
  if (!/^[A-Za-z0-9._/-]+$/.test(branch)) return json({ error: 'GitHub 分支配置无效。' }, 503);
  const filePath = `content/posts/${slug}.md`;
  const base = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${filePath.split('/').map(encodeURIComponent).join('/')}`;
  let sha;
  const readResponse = await githubRequest(`${base}?ref=${encodeURIComponent(branch)}`, env.GITHUB_TOKEN);
  if (readResponse.ok) {
    const current = await readResponse.json();
    sha = current.sha;
  } else if (readResponse.status !== 404) {
    return json({ error: `无法读取 GitHub 文章 (${readResponse.status})。请检查仓库权限与分支。` }, 502);
  }
  const markdownFile = makeMarkdown({ title, date, summary, tags, markdown });
  const payload = { message: `${sha ? 'Update' : 'Add'} post: ${title}`, content: base64Utf8(markdownFile), branch, ...(sha ? { sha } : {}) };
  const writeResponse = await githubRequest(base, env.GITHUB_TOKEN, { method: 'PUT', body: JSON.stringify(payload) });
  if (!writeResponse.ok) {
    const status = writeResponse.status;
    return json({ error: status === 409 || status === 422 ? 'GitHub 内容发生冲突，请刷新文章列表后重试。' : `GitHub 保存失败 (${status})。请确认 Token 具有该仓库 Contents: Read and write 权限。` }, status === 409 ? 409 : 502);
  }
  const commitResult = await writeResponse.json();
  let deployTriggered = false;
  const deployHook = env.CLOUDFLARE_WORKER_DEPLOY_HOOK || env.CLOUDFLARE_PAGES_DEPLOY_HOOK;
  if (deployHook) {
    try {
      const deployResponse = await fetch(deployHook, { method: 'POST', signal: AbortSignal.timeout(10_000) });
      deployTriggered = deployResponse.ok;
    } catch (_) { deployTriggered = false; }
  }
  return json({ saved: true, path: filePath, commit: commitResult.commit?.html_url || '', deployTriggered, message: deployTriggered ? '文章已保存，Cloudflare Worker 已收到部署触发。' : '文章已提交到 GitHub。若仓库已连接 Cloudflare Workers Builds，提交会自动触发部署；否则请配置 Worker 部署 Hook 或手动重新部署。' });
}
export function onRequest({ request, env }) {
  if (request.method !== 'POST') return json({ error: '仅支持 POST 请求。' }, 405, { Allow: 'POST' });
  return onRequestPost({ request, env });
}
