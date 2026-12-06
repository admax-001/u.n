'use strict';

import { ERROR_CODES, success } from '../_contract.js';
import { error, getAdminSession, json, methodNotAllowed, parseJson, requireDb, sameOrigin, serverError } from '../auth/_auth.js';

export const SITE_SETTING_LIMITS = Object.freeze({
  site_title: 120,
  site_description: 280,
  theme_ink: 7,
  theme_blue: 7,
  theme_paper: 7,
});

function validValue(key, value) {
  if (typeof value !== 'string' || value.length > SITE_SETTING_LIMITS[key]) return false;
  return key.startsWith('theme_') ? /^#[0-9a-fA-F]{6}$/.test(value) : true;
}

export async function readPublicSettings(db) {
  const keys = Object.keys(SITE_SETTING_LIMITS);
  const rows = await db.prepare(`SELECT key, value FROM settings WHERE key IN (${keys.map(() => '?').join(',')})`)
    .bind(...keys).all();
  return Object.fromEntries((rows.results || []).map(row => [row.key, row.value]));
}

export async function onRequest({ request, env }) {
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  if (!await getAdminSession(request, env)) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);

  try {
    const db = requireDb(env);
    if (request.method === 'GET') return json(success(await readPublicSettings(db)));
    if (request.method !== 'PUT') return methodNotAllowed('GET, PUT');

    let body;
    try { body = await parseJson(request); } catch (_) {
      return error(ERROR_CODES.VALIDATION, '请求 JSON 无效或过大。', 400);
    }
    if (!body?.settings || typeof body.settings !== 'object' || Array.isArray(body.settings)) {
      return error(ERROR_CODES.VALIDATION, 'settings 必须是 JSON 对象。', 422);
    }
    const entries = Object.entries(body.settings);
    if (!entries.length || entries.some(([key, value]) => !Object.hasOwn(SITE_SETTING_LIMITS, key) || !validValue(key, value))) {
      return error(ERROR_CODES.VALIDATION, '设置字段无效或超出长度限制。', 422);
    }
    await db.batch(entries.map(([key, value]) => db.prepare(`INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).bind(key, value)));
    return json(success(await readPublicSettings(db)));
  } catch (_) {
    return serverError();
  }
}
