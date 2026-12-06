'use strict';

import { ERROR_CODES, success } from '../../_contract.js';
import { error, getAdminSession, hashPassword, json, methodNotAllowed, parseJson, requireDb, sameOrigin, serverError } from '../../auth/_auth.js';

const USERNAME = /^[a-zA-Z0-9._-]{3,48}$/;
const MIN_PASSWORD_LENGTH = 12;

export async function onRequest({ request, env, params }) {
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  const session = await getAdminSession(request, env);
  if (!session) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);
  const id = Number(params?.id);
  if (!Number.isSafeInteger(id) || id < 1) return error(ERROR_CODES.VALIDATION, '用户 ID 无效。', 422);

  try {
    const db = requireDb(env);
    const user = await db.prepare('SELECT id, username, created_at FROM admin_users WHERE id = ? AND is_admin = 1')
      .bind(id).first();
    if (!user) return error(ERROR_CODES.NOT_FOUND, '管理员不存在。', 404);
    if (request.method === 'GET') return json(success({ id: Number(user.id), username: user.username, createdAt: user.created_at }));

    if (request.method === 'DELETE') {
      if (Number(session.id) === id) return error(ERROR_CODES.VALIDATION, '不能删除当前登录的管理员。', 409);
      const result = await db.prepare(`DELETE FROM admin_users
        WHERE id = ? AND is_admin = 1
        AND (SELECT COUNT(*) FROM admin_users WHERE is_admin = 1) > 1`).bind(id).run();
      if (!result.meta?.changes) return error(ERROR_CODES.VALIDATION, '至少需要保留一个管理员。', 409);
      return json(success({ id, deleted: true }));
    }

    if (!['PUT', 'PATCH'].includes(request.method)) return methodNotAllowed('GET, PUT, PATCH, DELETE');
    let body;
    try { body = await parseJson(request); } catch (_) {
      return error(ERROR_CODES.VALIDATION, '请求 JSON 无效或过大。', 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some(key => !['username', 'password'].includes(key))) {
      return error(ERROR_CODES.VALIDATION, '仅支持更新 username 和 password。', 422);
    }
    const fields = [];
    const values = [];
    if ('username' in body) {
      if (typeof body.username !== 'string' || !USERNAME.test(body.username)) return error(ERROR_CODES.VALIDATION, '用户名格式无效。', 422);
      fields.push('username = ?');
      values.push(body.username);
    }
    if ('password' in body) {
      if (typeof body.password !== 'string' || body.password.length < MIN_PASSWORD_LENGTH || body.password.length > 256) {
        return error(ERROR_CODES.VALIDATION, `密码需为 ${MIN_PASSWORD_LENGTH}–256 个字符。`, 422);
      }
      fields.push('password_hash = ?');
      values.push(await hashPassword(body.password));
    }
    if (!fields.length) return error(ERROR_CODES.VALIDATION, '没有可更新的字段。', 422);
    fields.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
    await db.prepare(`UPDATE admin_users SET ${fields.join(', ')} WHERE id = ?`).bind(...values, id).run();
    const updated = await db.prepare('SELECT id, username, created_at FROM admin_users WHERE id = ?').bind(id).first();
    return json(success({ id: Number(updated.id), username: updated.username, createdAt: updated.created_at }));
  } catch (caught) {
    if (String(caught?.message || '').includes('UNIQUE')) return error(ERROR_CODES.VALIDATION, '用户名已存在。', 409);
    return serverError();
  }
}
