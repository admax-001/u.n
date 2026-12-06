'use strict';

import { ERROR_CODES, failure, success } from '../_contract.js';

const encoder = new TextEncoder();
const SESSION_SECONDS = 8 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 8;
const COOKIE_NAME = 'canvas_admin';

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      ...headers,
    },
  });
}

export function ok(data, headers = {}) { return json(success(data), 200, headers); }
export function error(code, message, status, data = null, headers = {}) {
  return json(failure(code, message, data), status, headers);
}

export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return request.headers.get('Sec-Fetch-Site') === 'same-origin';
  try { return new URL(origin).origin === new URL(request.url).origin; } catch (_) { return false; }
}

export function requireDb(env) {
  if (!env?.DB || typeof env.DB.prepare !== 'function') throw new Error('D1 binding DB is not configured');
  return env.DB;
}

function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
function fromBase64url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}
function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function hashPassword(password) {
  const iterations = 310000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return `pbkdf2-sha256$${iterations}$${base64url(salt)}$${base64url(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, encoded) {
  if (typeof password !== 'string' || typeof encoded !== 'string') return false;
  const [algorithm, iterationsText, saltText, expectedText] = encoded.split('$');
  const iterations = Number(iterationsText);
  if (algorithm !== 'pbkdf2-sha256' || !Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000) return false;
  try {
    const salt = fromBase64url(saltText);
    const expected = fromBase64url(expectedText);
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const actual = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, expected.length * 8));
    return equalBytes(actual, expected);
  } catch (_) { return false; }
}

function secureCookie(request) {
  return new URL(request.url).protocol === 'https:' ? '; Secure' : '';
}

function sessionSigningSecret(env, id) {
  return id === 0
    ? `${env.ADMIN_SESSION_SECRET || 'admin-password-session'}:${env.ADMIN_PASSWORD}`
    : env.ADMIN_SESSION_SECRET;
}

export async function createSessionCookie(env, request, user) {
  const isEnvironmentLogin = Number(user.id) === 0;
  if (isEnvironmentLogin && (typeof env.ADMIN_PASSWORD !== 'string' || env.ADMIN_PASSWORD.length < 8 || env.ADMIN_PASSWORD.length > 256)) {
    throw new Error('ADMIN_PASSWORD must contain 8 to 256 characters');
  }
  if (!isEnvironmentLogin && (typeof env.ADMIN_SESSION_SECRET !== 'string' || env.ADMIN_SESSION_SECRET.length < 32)) {
    throw new Error('ADMIN_SESSION_SECRET must contain at least 32 characters');
  }
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const nonce = base64url(crypto.getRandomValues(new Uint8Array(18)));
  const payload = `${user.id}.${expires}.${nonce}`;
  const signature = base64url(await hmac(sessionSigningSecret(env, Number(user.id)), payload));
  return `${COOKIE_NAME}=${payload}.${signature}; Path=/api/v1/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secureCookie(request)}`;
}

export function clearSessionCookie(request) {
  return `${COOKIE_NAME}=; Path=/api/v1/; Max-Age=0; HttpOnly; SameSite=Strict${secureCookie(request)}`;
}

export function clearLegacySessionCookie(request) {
  return `${COOKIE_NAME}=; Path=/api/v1/auth; Max-Age=0; HttpOnly; SameSite=Strict${secureCookie(request)}`;
}

function getCookie(request) {
  return (request.headers.get('Cookie') || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1) || '';
}

export async function getAdminSession(request, env) {
  const token = getCookie(request);
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [idText, expiresText, nonce, signatureText] = parts;
  const id = Number(idText);
  const expires = Number(expiresText);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(id) || id < 0 || !Number.isSafeInteger(expires) || expires <= now || expires > now + SESSION_SECONDS + 60 || !nonce) return null;
  if (id === 0 && (typeof env.ADMIN_PASSWORD !== 'string' || env.ADMIN_PASSWORD.length < 8 || env.ADMIN_PASSWORD.length > 256)) return null;
  if (id !== 0 && (typeof env?.ADMIN_SESSION_SECRET !== 'string' || env.ADMIN_SESSION_SECRET.length < 32)) return null;
  try {
    const expected = await hmac(sessionSigningSecret(env, id), `${id}.${expires}.${nonce}`);
    if (!equalBytes(expected, fromBase64url(signatureText))) return null;
    if (id === 0) {
      return { id: 0, username: '环境管理员', authMode: 'environment' };
    }
    const db = requireDb(env);
    const user = await db.prepare('SELECT id, username FROM admin_users WHERE id = ? AND is_admin = 1 LIMIT 1').bind(id).first();
    return user ? { ...user, authMode: 'database' } : null;
  } catch (_) { return null; }
}

export async function requireAdmin(request, env) {
  const user = await getAdminSession(request, env);
  if (!user) return { user: null, response: error(ERROR_CODES.UNAUTHORIZED, '请先登录管理员账号。', 401) };
  return { user, response: null };
}

async function hashIp(request, secret) {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  return base64url(await digest(`${secret}:${ip}`));
}

export async function isLoginRateLimited(request, env) {
  const db = requireDb(env);
  const now = Date.now();
  const rateLimitSecret = env.ADMIN_SESSION_SECRET || env.ADMIN_PASSWORD;
  if (typeof rateLimitSecret !== 'string' || !rateLimitSecret) throw new Error('An admin secret is required for login rate limiting');
  const ipHash = await hashIp(request, rateLimitSecret);
  const row = await db.prepare(`
    INSERT INTO auth_attempts (ip_hash, window_started_at, attempts)
    VALUES (?, ?, 1)
    ON CONFLICT(ip_hash) DO UPDATE SET
      attempts = CASE WHEN auth_attempts.window_started_at <= ? THEN 1 ELSE auth_attempts.attempts + 1 END,
      window_started_at = CASE WHEN auth_attempts.window_started_at <= ? THEN ? ELSE auth_attempts.window_started_at END,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    RETURNING attempts
  `).bind(ipHash, now, now - LOGIN_WINDOW_MS, now - LOGIN_WINDOW_MS, now).first();
  return Number(row?.attempts || 0) > LOGIN_LIMIT;
}

export function parseJson(request) {
  const type = request.headers.get('Content-Type') || '';
  if (!type.toLowerCase().includes('application/json')) return Promise.reject(new Error('Content-Type must be application/json'));
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > 8192) return Promise.reject(new Error('Request body too large'));
  return request.json();
}

export function methodNotAllowed(allow) {
  return error(ERROR_CODES.VALIDATION, '请求方法不支持。', 405, null, { Allow: allow });
}

export function serverError() {
  return error(ERROR_CODES.SERVER_ERROR, '服务暂时不可用，请稍后重试。', 500);
}

export async function compareSecret(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string' || !expected) return false;
  return equalBytes(await digest(candidate), await digest(expected));
}
