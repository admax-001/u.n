'use strict';

import { ERROR_CODES } from '../_contract.js';
import { compareSecret, createSessionCookie, error, isLoginRateLimited, json, methodNotAllowed, parseJson, sameOrigin, serverError } from './_auth.js';

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  if (typeof env?.ADMIN_PASSWORD !== 'string') {
    return error(ERROR_CODES.SERVER_ERROR, '当前 Worker 未读取到 ADMIN_PASSWORD。请检查此 Worker 的 Production/Preview Secrets 名称和部署环境，然后重新部署。', 503);
  }
  if (env.ADMIN_PASSWORD.length < 8 || env.ADMIN_PASSWORD.length > 256) {
    return error(ERROR_CODES.SERVER_ERROR, 'ADMIN_PASSWORD 必须为 8–256 个字符。', 503);
  }

  let body;
  try { body = await parseJson(request); } catch (_) {
    return error(ERROR_CODES.VALIDATION, '请求 JSON 无效或过大。', 400);
  }
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password || password.length > 256) {
    return error(ERROR_CODES.VALIDATION, '密码不能为空且不能超过 256 个字符。', 422);
  }

  try {
    if (await isLoginRateLimited(request, env)) {
      return error(ERROR_CODES.RATE_LIMITED, '登录尝试次数过多，请 15 分钟后重试。', 429, null, { 'Retry-After': '900' });
    }
  } catch (_) {
    return error(ERROR_CODES.SERVER_ERROR, '登录服务暂不可用：请确认当前 Worker 已绑定正确的 D1 数据库，并已应用 migrations/0002_auth_attempts.sql。', 503);
  }

  try {
    if (!await compareSecret(password, env.ADMIN_PASSWORD)) {
      return error(ERROR_CODES.UNAUTHORIZED, '密码不正确。', 401);
    }
    const user = { id: 0, username: '环境管理员' };
    return json({ code: 0, message: 'ok', data: { id: user.id, username: user.username, authMode: 'environment' } }, 200, {
      'Set-Cookie': await createSessionCookie(env, request, user),
    });
  } catch (_) { return serverError(); }
}
