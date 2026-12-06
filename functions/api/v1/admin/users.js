'use strict';

import { ERROR_CODES, pageData, success } from '../_contract.js';
import { error, getAdminSession, hashPassword, json, methodNotAllowed, parseJson, requireDb, sameOrigin, serverError } from '../auth/_auth.js';

const USERNAME = /^[a-zA-Z0-9._-]{3,48}$/;
const MIN_PASSWORD_LENGTH = 12;

function mapUser(row) {
  return { id: Number(row.id), username: row.username, createdAt: row.created_at };
}

export async function onRequest({ request, env }) {
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  if (!await getAdminSession(request, env)) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);

  try {
    const db = requireDb(env);
    if (request.method === 'GET') {
      const url = new URL(request.url);
      const page = Math.max(1, Math.min(100000, Number(url.searchParams.get('page') || 1)));
      const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get('page_size') || 20)));
      const [rows, count] = await Promise.all([
        db.prepare('SELECT id, username, created_at FROM admin_users WHERE is_admin = 1 ORDER BY id ASC LIMIT ? OFFSET ?')
          .bind(pageSize, (page - 1) * pageSize).all(),
        db.prepare('SELECT COUNT(*) AS total FROM admin_users WHERE is_admin = 1').first(),
      ]);
      return json(success(pageData((rows.results || []).map(mapUser), Number(count?.total || 0), page, pageSize)));
    }

    if (request.method !== 'POST') return methodNotAllowed('GET, POST');
    let body;
    try { body = await parseJson(request); } catch (_) {
      return error(ERROR_CODES.VALIDATION, '请求 JSON 无效或过大。', 400);
    }
    if (typeof body?.username !== 'string' || !USERNAME.test(body.username) || typeof body?.password !== 'string' ||
        body.password.length < MIN_PASSWORD_LENGTH || body.password.length > 256) {
      return error(ERROR_CODES.VALIDATION, `用户名格式无效；密码需为 ${MIN_PASSWORD_LENGTH}–256 个字符。`, 422);
    }
    const passwordHash = await hashPassword(body.password);
    const result = await db.prepare('INSERT INTO admin_users (username, password_hash, is_admin) VALUES (?, ?, 1)')
      .bind(body.username, passwordHash).run();
    const row = await db.prepare('SELECT id, username, created_at FROM admin_users WHERE id = ?')
      .bind(result.meta.last_row_id).first();
    return json(success(mapUser(row)), 201);
  } catch (caught) {
    if (String(caught?.message || '').includes('UNIQUE')) return error(ERROR_CODES.VALIDATION, '用户名已存在。', 409);
    return serverError();
  }
}
