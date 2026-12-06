'use strict';

import { ERROR_CODES, pageData, success } from '../_contract.js';
import { error, getAdminSession, json, methodNotAllowed, requireDb, sameOrigin, serverError } from '../auth/_auth.js';

export async function onRequest({ request, env }) {
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  if (!await getAdminSession(request, env)) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);
  if (request.method !== 'GET') return methodNotAllowed('GET');

  try {
    const db = requireDb(env);
    const rows = await db.prepare('SELECT id, slug, name, description, enabled, updated_at FROM plugins ORDER BY id ASC').all();
    const items = (rows.results || []).map(row => ({
      id: Number(row.id),
      slug: row.slug,
      name: row.name,
      description: row.description,
      enabled: Boolean(row.enabled),
      updatedAt: row.updated_at,
    }));
    return json(success(pageData(items, items.length, 1, items.length || 20)));
  } catch (_) {
    return serverError();
  }
}
