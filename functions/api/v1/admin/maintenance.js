'use strict';

import { ERROR_CODES, success } from '../_contract.js';
import { error, getAdminSession, json, methodNotAllowed, requireDb, sameOrigin, serverError } from '../auth/_auth.js';

export async function onRequest({ request, env }) {
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  if (!await getAdminSession(request, env)) return error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401);
  if (request.method !== 'GET' && request.method !== 'POST') return methodNotAllowed('GET, POST');

  try {
    const db = requireDb(env);
    if (request.method === 'POST') {
      const [attempts, visitors, reads] = await db.batch([
        db.prepare("DELETE FROM auth_attempts WHERE updated_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-90 days')"),
        db.prepare("DELETE FROM visitors WHERE date < date('now', '-365 days')"),
        db.prepare("DELETE FROM post_reads WHERE date < date('now', '-365 days')"),
      ]);
      return json(success({
        cleaned: {
          authAttempts: Number(attempts.meta?.changes || 0),
          visitors: Number(visitors.meta?.changes || 0),
          reads: Number(reads.meta?.changes || 0),
        },
      }));
    }

    const [adminCount, postCount, pendingComments, staleAttempts, staleVisitors] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS count FROM admin_users WHERE is_admin = 1').first(),
      db.prepare('SELECT COUNT(*) AS count FROM posts').first(),
      db.prepare("SELECT COUNT(*) AS count FROM comments WHERE status = 'pending'").first(),
      db.prepare("SELECT COUNT(*) AS count FROM auth_attempts WHERE updated_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-90 days')").first(),
      db.prepare("SELECT COUNT(*) AS count FROM visitors WHERE date < date('now', '-365 days')").first(),
    ]);
    return json(success({
      database: 'connected',
      administrators: Number(adminCount?.count || 0),
      posts: Number(postCount?.count || 0),
      pendingComments: Number(pendingComments?.count || 0),
      cleanupCandidates: {
        authAttempts: Number(staleAttempts?.count || 0),
        visitors: Number(staleVisitors?.count || 0),
      },
      checkedAt: new Date().toISOString(),
    }));
  } catch (_) {
    return serverError();
  }
}
