'use strict';

import { ERROR_CODES, success } from '../_contract.js';
import { error, getAdminSession, json, methodNotAllowed, requireDb, sameOrigin, serverError } from '../auth/_auth.js';

const EXPORT_TABLES = ['posts', 'pages', 'comments', 'friends', 'skills', 'categories', 'tags', 'projects', 'assets', 'settings', 'plugins'];

export async function onRequest({ request, env }) {
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  if (!await getAdminSession(request, env)) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);
  if (request.method !== 'GET') return methodNotAllowed('GET');

  try {
    const db = requireDb(env);
    const tables = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    const available = new Set((tables.results || []).map(row => row.name));
    const data = {};
    for (const table of EXPORT_TABLES) {
      if (available.has(table)) {
        const rows = await db.prepare(`SELECT * FROM ${table} LIMIT 5001`).all();
        if ((rows.results || []).length > 5000) {
          return error(ERROR_CODES.VALIDATION, `表 ${table} 超过单次导出上限，请先分批备份。`, 413);
        }
        data[table] = rows.results || [];
      }
    }
    return json(success({ generatedAt: new Date().toISOString(), data }), 200, {
      'Content-Disposition': 'attachment; filename="canvas-backup.json"',
    });
  } catch (_) {
    return serverError();
  }
}
