'use strict';

import { ERROR_CODES } from '../_contract.js';
import { error, getAdminSession, methodNotAllowed, ok, sameOrigin, serverError } from './_auth.js';

export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return methodNotAllowed('GET');
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  try {
    const user = await getAdminSession(request, env);
    if (!user) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);
    return ok({ id: Number(user.id), username: user.username, authMode: user.authMode });
  } catch (_) { return serverError(); }
}
