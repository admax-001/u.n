'use strict';

import { success } from './_contract.js';
import { json, methodNotAllowed, requireDb, serverError } from './auth/_auth.js';
import { readPublicSettings } from './admin/settings.js';

export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return methodNotAllowed('GET');
  try {
    return json(success(await readPublicSettings(requireDb(env))), 200, { 'Cache-Control': 'public, max-age=60' });
  } catch (_) {
    return serverError();
  }
}
