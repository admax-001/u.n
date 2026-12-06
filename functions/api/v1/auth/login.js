'use strict';

import { ERROR_CODES } from '../_contract.js';
import { compareSecret, createSessionCookie, error, isLoginRateLimited, json, methodNotAllowed, parseJson, requireDb, sameOrigin, serverError, verifyPassword } from './_auth.js';

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  const hasEnvironmentPassword = typeof env?.ADMIN_PASSWORD === 'string';
  if (!hasEnvironmentPassword && (typeof env?.ADMIN_SESSION_SECRET !== 'string' || env.ADMIN_SESSION_SECRET.length < 32)) {
    return error(ERROR_CODES.SERVER_ERROR, '请配置至少 32 个字符的 ADMIN_SESSION_SECRET。', 503);
  }

  let body;
  try { body = await parseJson(request); } catch (_) {
    return error(ERROR_CODES.VALIDATION, '请求 JSON 无效或过大。', 400);
  }
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password || password.length > 256) {
    return error(ERROR_CODES.VALIDATION, '密码不能为空且不能超过 256 个字符。', 422);
  }

  try {
    const db = requireDb(env);
    if (await isLoginRateLimited(request, env)) {
      return error(ERROR_CODES.RATE_LIMITED, '登录尝试次数过多，请 15 分钟后重试。', 429, null, { 'Retry-After': '900' });
    }
    let user;
    let authMode;
    if (typeof env.ADMIN_PASSWORD === 'string') {
      if (env.ADMIN_PASSWORD.length < 8 || env.ADMIN_PASSWORD.length > 256) {
        return error(ERROR_CODES.SERVER_ERROR, 'ADMIN_PASSWORD 必须为 8–256 个字符。', 503);
      }
      if (!await compareSecret(password, env.ADMIN_PASSWORD)) {
        return error(ERROR_CODES.UNAUTHORIZED, '密码不正确。', 401);
      }
      user = { id: 0, username: '环境管理员' };
      authMode = 'environment';
    } else {
      if (!username || username.length > 48) {
        return error(ERROR_CODES.SERVER_ERROR, '请在 Worker Secrets 中配置 ADMIN_PASSWORD。', 503);
      }
      user = await db.prepare('SELECT id, username, password_hash FROM admin_users WHERE username = ? AND is_admin = 1 LIMIT 1').bind(username).first();
      if (!user || !await verifyPassword(password, user.password_hash)) {
        return error(ERROR_CODES.UNAUTHORIZED, '用户名或密码不正确。', 401);
      }
      authMode = 'database';
    }
    return json({ code: 0, message: 'ok', data: { id: Number(user.id), username: user.username, authMode } }, 200, {
      'Set-Cookie': await createSessionCookie(env, request, user),
    });
  } catch (_) { return serverError(); }
}
