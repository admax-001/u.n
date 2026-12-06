import assert from 'node:assert/strict';
import worker, { handleRequest } from '../src/index.js';

const assetRequests = [];
const env = {
  ASSETS: {
    fetch(request) {
      assetRequests.push(new URL(request.url).pathname);
      return Promise.resolve(new Response(`asset:${new URL(request.url).pathname}`));
    },
  },
};

const homepage = await worker.fetch(new Request('https://example.test/'), env, {});
assert.equal(await homepage.text(), 'asset:/');
assert.deepEqual(assetRequests, ['/']);

const api404 = await handleRequest(new Request('https://example.test/api/not-a-route'), env);
assert.equal(api404.status, 404);
assert.equal((await api404.json()).code, 404001);
assert.deepEqual(assetRequests, ['/']);

const login = await handleRequest(new Request('https://example.test/api/v1/auth/login', {
  method: 'POST',
  headers: { Origin: 'https://example.test', 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'password' }),
}), env);
assert.equal(login.status, 503);
assert.equal((await login.json()).code, 500001);

const routes = [
  '/api/chat',
  '/api/admin/stats',
  '/api/editor/posts',
  '/api/editor/session',
  '/api/v1/admin/announcement',
  '/api/v1/admin/friends',
  '/api/v1/admin/friends/1',
  '/api/v1/admin/maintenance',
  '/api/v1/admin/manage/pages',
  '/api/v1/admin/manage/pages/1',
  '/api/v1/admin/posts',
  '/api/v1/admin/posts/test-post',
  '/api/v1/admin/plugins',
  '/api/v1/admin/plugins/ai-assistant',
  '/api/v1/admin/settings',
  '/api/v1/admin/skills',
  '/api/v1/admin/skills/1',
  '/api/v1/admin/stats/overview',
  '/api/v1/admin/terms/categories',
  '/api/v1/admin/terms/categories/example',
  '/api/v1/admin/tools',
  '/api/v1/admin/users',
  '/api/v1/admin/users/1',
  '/api/v1/auth/bootstrap',
  '/api/v1/auth/login',
  '/api/v1/auth/logout',
  '/api/v1/auth/me',
  '/api/v1/announcement',
  '/api/v1/canvas/data',
  '/api/v1/friends',
  '/api/v1/friends-public',
  '/api/v1/posts',
  '/api/v1/posts/example',
  '/api/v1/read',
  '/api/v1/settings',
  '/api/v1/skills',
  '/api/v1/terms/categories',
];
for (const pathname of routes) {
  const response = await handleRequest(new Request(`https://example.test${pathname}`, {
    headers: { Origin: 'https://example.test' },
  }), env);
  assert.notEqual(response.status, 404, `Worker route is registered: ${pathname}`);
}

const editorEnv = {
  ...env,
  DB: {
    prepare() {
      return { bind() { return { first: async () => ({ enabled: 1 }) }; } };
    },
  },
};
const editorLogout = await handleRequest(new Request('https://example.test/api/editor/session', {
  method: 'DELETE',
  headers: { Origin: 'https://example.test' },
}), editorEnv);
assert.equal(editorLogout.status, 200);
assert.match(editorLogout.headers.get('Set-Cookie') || '', /canvas_editor=.*Max-Age=0/);

console.log('Worker runtime routing tests passed.');
