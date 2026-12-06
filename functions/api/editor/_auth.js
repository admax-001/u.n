'use strict';

const encoder = new TextEncoder();
const SESSION_SECONDS = 8 * 60 * 60;

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}
export function isSameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return request.headers.get('Sec-Fetch-Site') === 'same-origin';
  try { return new URL(origin).origin === new URL(request.url).origin; } catch (_) { return false; }
}
function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function fromBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, ch => ch.charCodeAt(0));
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}
export async function makeSessionCookie(env, request) {
  if (!env.EDITOR_SESSION_SECRET) throw new Error('EDITOR_SESSION_SECRET is not configured');
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const nonce = toBase64Url(crypto.getRandomValues(new Uint8Array(18)));
  const payload = `${expires}.${nonce}`;
  const signature = toBase64Url(await hmac(env.EDITOR_SESSION_SECRET, payload));
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `canvas_editor=${payload}.${signature}; Path=/api/editor; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secure}`;
}
export function clearEditorSessionCookie(request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `canvas_editor=; Path=/api/editor; Max-Age=0; HttpOnly; SameSite=Strict${secure}`;
}
export async function hasEditorSession(request, env) {
  if (!env.EDITOR_SESSION_SECRET) return false;
  const cookie = request.headers.get('Cookie') || '';
  const token = cookie.split(';').map(part => part.trim()).find(part => part.startsWith('canvas_editor='))?.slice('canvas_editor='.length);
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expires, nonce, signature] = parts;
  if (!/^\d+$/.test(expires) || Number(expires) <= Math.floor(Date.now() / 1000) || Number(expires) > Math.floor(Date.now() / 1000) + SESSION_SECONDS + 60 || !nonce || !signature) return false;
  try {
    const expected = await hmac(env.EDITOR_SESSION_SECRET, `${expires}.${nonce}`);
    const actual = fromBase64Url(signature);
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
    return diff === 0;
  } catch (_) { return false; }
}
export async function verifyPassword(candidate, expected) {
  if (!expected || typeof candidate !== 'string') return false;
  const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
  const [a, b] = await Promise.all([digest(candidate), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
export function readRateLimited(request, keyPrefix, limit = 8) {
  const key = `${keyPrefix}:${request.headers.get('CF-Connecting-IP') || 'unknown'}`;
  const now = Date.now();
  globalThis.__editorRateLimits ||= new Map();
  const limits = globalThis.__editorRateLimits;
  let item = limits.get(key);
  if (!item || now - item.start > 60_000) item = { start: now, count: 0 };
  item.count++;
  limits.set(key, item);
  if (limits.size > 2000) for (const [k, value] of limits) if (now - value.start > 60_000) limits.delete(k);
  return item.count > limit;
}
