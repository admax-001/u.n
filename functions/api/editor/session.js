'use strict';
import { clearEditorSessionCookie, hasEditorSession, json, isSameOrigin, makeSessionCookie, readRateLimited, verifyPassword } from './_auth.js';
import { featureEnabled } from '../v1/admin/_plugins.js';

export async function onRequest({ request, env }) {
  if (!['GET', 'POST', 'DELETE'].includes(request.method)) return json({ error: '仅支持 GET、POST 和 DELETE。' }, 405, { Allow: 'GET, POST, DELETE' });
  if (!isSameOrigin(request)) return json({ error: '只允许本站同源请求。' }, 403);
  try {
    if (!await featureEnabled(env, 'markdown-editor')) return json({ error: 'Markdown 编辑器已由管理员停用。' }, 503);
  } catch (_) {
    return json({ error: '编辑器功能状态不可用，请检查 D1 绑定和迁移。' }, 503);
  }
  if (request.method === 'GET') {
    return json({ authenticated: await hasEditorSession(request, env) });
  }
  if (request.method === 'DELETE') {
    return json({ authenticated: false }, 200, { 'Set-Cookie': clearEditorSessionCookie(request) });
  }
  if (readRateLimited(request, 'editor-login', 8)) return json({ error: '尝试次数过多，请一分钟后重试。' }, 429);
  if (!env.EDITOR_PASSWORD || !env.EDITOR_SESSION_SECRET) return json({ error: '编辑器尚未配置管理员密码和会话密钥。' }, 503);
  let body;
  try { body = await request.json(); } catch (_) { return json({ error: '请求格式无效。' }, 400); }
  if (typeof body?.password !== 'string' || body.password.length > 512 || !await verifyPassword(body.password, env.EDITOR_PASSWORD)) {
    return json({ error: '密码不正确。' }, 401);
  }
  return json({ authenticated: true }, 200, { 'Set-Cookie': await makeSessionCookie(env, request) });
}
