'use strict';

import * as chat from '../functions/api/chat.js';
import * as dashboardStats from '../functions/api/admin/stats.js';
import * as editorPosts from '../functions/api/editor/posts.js';
import * as editorSession from '../functions/api/editor/session.js';
import * as adminAnnouncement from '../functions/api/v1/admin/announcement.js';
import * as adminFriends from '../functions/api/v1/admin/friends.js';
import * as adminFriend from '../functions/api/v1/admin/friends/[id].js';
import * as adminManageCollection from '../functions/api/v1/admin/manage/[resource].js';
import * as adminManageItem from '../functions/api/v1/admin/manage/[resource]/[id].js';
import * as adminPosts from '../functions/api/v1/admin/posts.js';
import * as adminPost from '../functions/api/v1/admin/posts/[slug].js';
import * as adminPlugins from '../functions/api/v1/admin/plugins.js';
import * as adminPlugin from '../functions/api/v1/admin/plugins/[slug].js';
import * as adminMaintenance from '../functions/api/v1/admin/maintenance.js';
import * as adminSettings from '../functions/api/v1/admin/settings.js';
import * as adminSkills from '../functions/api/v1/admin/skills.js';
import * as adminSkill from '../functions/api/v1/admin/skills/[id].js';
import * as adminStats from '../functions/api/v1/admin/stats/overview.js';
import * as adminTerms from '../functions/api/v1/admin/terms/[resource].js';
import * as adminTerm from '../functions/api/v1/admin/terms/[resource].js';
import * as adminTools from '../functions/api/v1/admin/tools.js';
import * as adminUsers from '../functions/api/v1/admin/users.js';
import * as adminUser from '../functions/api/v1/admin/users/[id].js';
import * as authBootstrap from '../functions/api/v1/auth/bootstrap.js';
import * as authLogin from '../functions/api/v1/auth/login.js';
import * as authLogout from '../functions/api/v1/auth/logout.js';
import * as authMe from '../functions/api/v1/auth/me.js';
import * as announcement from '../functions/api/v1/announcement.js';
import * as canvasData from '../functions/api/v1/canvas/data.js';
import * as friends from '../functions/api/v1/friends.js';
import * as friendsPublic from '../functions/api/v1/friends-public.js';
import * as publicPosts from '../functions/api/v1/posts.js';
import * as publicPost from '../functions/api/v1/posts/[slug].js';
import * as read from '../functions/api/v1/read.js';
import * as skills from '../functions/api/v1/skills.js';
import * as publicSettings from '../functions/api/v1/settings.js';
import * as publicTerms from '../functions/api/v1/terms/[resource].js';

const exactRoutes = new Map([
  ['/api/chat', chat],
  ['/api/admin/stats', dashboardStats],
  ['/api/editor/posts', editorPosts],
  ['/api/editor/session', editorSession],
  ['/api/v1/admin/announcement', adminAnnouncement],
  ['/api/v1/admin/friends', adminFriends],
  ['/api/v1/admin/maintenance', adminMaintenance],
  ['/api/v1/admin/posts', adminPosts],
  ['/api/v1/admin/plugins', adminPlugins],
  ['/api/v1/admin/settings', adminSettings],
  ['/api/v1/admin/skills', adminSkills],
  ['/api/v1/admin/stats/overview', adminStats],
  ['/api/v1/admin/tools', adminTools],
  ['/api/v1/admin/users', adminUsers],
  ['/api/v1/auth/bootstrap', authBootstrap],
  ['/api/v1/auth/login', authLogin],
  ['/api/v1/auth/logout', authLogout],
  ['/api/v1/auth/me', authMe],
  ['/api/v1/announcement', announcement],
  ['/api/v1/canvas/data', canvasData],
  ['/api/v1/friends', friends],
  ['/api/v1/friends-public', friendsPublic],
  ['/api/v1/posts', publicPosts],
  ['/api/v1/read', read],
  ['/api/v1/skills', skills],
  ['/api/v1/settings', publicSettings],
]);

const parameterRoutes = [
  [/^\/api\/v1\/admin\/friends\/([^/]+)$/, adminFriend, ['id']],
  [/^\/api\/v1\/admin\/manage\/([^/]+)\/([^/]+)$/, adminManageItem, ['resource', 'id']],
  [/^\/api\/v1\/admin\/manage\/([^/]+)$/, adminManageCollection, ['resource']],
  [/^\/api\/v1\/admin\/plugins\/([^/]+)$/, adminPlugin, ['slug']],
  [/^\/api\/v1\/admin\/posts\/([^/]+)$/, adminPost, ['slug']],
  [/^\/api\/v1\/admin\/skills\/([^/]+)$/, adminSkill, ['id']],
  [/^\/api\/v1\/admin\/terms\/([^/]+)\/([^/]+)$/, adminTerm, ['resource', 'slug']],
  [/^\/api\/v1\/admin\/terms\/([^/]+)$/, adminTerms, ['resource']],
  [/^\/api\/v1\/admin\/users\/([^/]+)$/, adminUser, ['id']],
  [/^\/api\/v1\/posts\/([^/]+)$/, publicPost, ['slug']],
  [/^\/api\/v1\/terms\/([^/]+)$/, publicTerms, ['resource']],
];

function decodeParams(match, keys) {
  const params = {};
  try {
    keys.forEach((key, index) => { params[key] = decodeURIComponent(match[index + 1]); });
  } catch (_) {
    return null;
  }
  return params;
}

function findRoute(pathname) {
  const exact = exactRoutes.get(pathname);
  if (exact) return { module: exact, params: {} };
  for (const [pattern, module, keys] of parameterRoutes) {
    const match = pathname.match(pattern);
    if (match) {
      const params = decodeParams(match, keys);
      return params ? { module, params } : null;
    }
  }
  return null;
}

function notFound() {
  return new Response(JSON.stringify({ code: 404001, message: '接口不存在。', data: null }), {
    status: 404,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function handleRequest(request, env, context = {}) {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (pathname.startsWith('/api/')) {
    const route = findRoute(pathname);
    if (!route) return notFound();
    const handler = route.module.onRequest || route.module[`onRequest${request.method[0]}${request.method.slice(1).toLowerCase()}`];
    if (typeof handler !== 'function') {
      return new Response(JSON.stringify({ code: 422001, message: '请求方法不支持。', data: null }), {
        status: 405,
        headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, POST, PUT, PATCH, DELETE' },
      });
    }
    return handler({ request, env, params: route.params, waitUntil: context.waitUntil?.bind(context) });
  }

  if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return new Response('Static asset binding ASSETS is not configured.', { status: 500 });
  }
  return env.ASSETS.fetch(request);
}

export default {
  fetch(request, env, context) {
    return handleRequest(request, env, context);
  },
};
