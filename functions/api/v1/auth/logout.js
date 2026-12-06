'use strict';

import { ERROR_CODES } from '../_contract.js';
import { clearLegacySessionCookie, clearSessionCookie, error, json, methodNotAllowed, sameOrigin } from './_auth.js';

export async function onRequest({ request }) {
  if (request.method !== 'POST') return methodNotAllowed('POST');
  if (!sameOrigin(request)) return error(ERROR_CODES.FORBIDDEN, '只允许本站同源请求。', 403);
  const response = json({ code: 0, message: 'ok', data: { loggedOut: true } }, 200, { 'Set-Cookie': clearSessionCookie(request) });
  response.headers.append('Set-Cookie', clearLegacySessionCookie(request));
  return response;
}
