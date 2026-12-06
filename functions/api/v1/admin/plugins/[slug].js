'use strict';

import { ERROR_CODES, success } from '../../_contract.js';
import { error, getAdminSession, json, methodNotAllowed, parseJson, requireDb, sameOrigin, serverError } from '../../auth/_auth.js';

export async function onRequest({ request, env, params }) {
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  if (!await getAdminSession(request, env)) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);
  if (request.method !== 'PATCH') return methodNotAllowed('PATCH');
  if (typeof params?.slug !== 'string' || !/^[a-z0-9-]+$/.test(params.slug)) {
    return error(ERROR_CODES.VALIDATION, '插件标识无效。', 422);
  }

  let body;
  try { body = await parseJson(request); } catch (_) {
    return error(ERROR_CODES.VALIDATION, '请求 JSON 无效或过大。', 400);
  }
  if (typeof body?.enabled !== 'boolean' || Object.keys(body).some(key => key !== 'enabled')) {
    return error(ERROR_CODES.VALIDATION, 'enabled 必须是布尔值。', 422);
  }
  try {
    const db = requireDb(env);
    const result = await db.prepare(`UPDATE plugins SET enabled = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE slug = ?`).bind(body.enabled ? 1 : 0, params.slug).run();
    if (!result.meta?.changes) return error(ERROR_CODES.NOT_FOUND, '插件不存在。', 404);
    const row = await db.prepare('SELECT id, slug, name, description, enabled, updated_at FROM plugins WHERE slug = ?')
      .bind(params.slug).first();
    return json(success({ ...row, id: Number(row.id), enabled: Boolean(row.enabled) }));
  } catch (_) {
    return serverError();
  }
}
