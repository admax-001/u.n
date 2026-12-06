'use strict';
import { ERROR_CODES, success } from './_contract.js';
import { error, json, methodNotAllowed, requireDb, serverError } from './auth/_auth.js';
import { featureEnabled } from './admin/_plugins.js';
export async function onRequest({ request, env }) {
  if (request.method !== 'GET') return methodNotAllowed('GET');
  try {
    if (!await featureEnabled(env, 'announcement-banner')) {
      return json(success({ id: 'announcement', text: '', enabled: false }), 200, { 'Cache-Control': 'public, max-age=60' });
    }
    const row = await requireDb(env).prepare("SELECT value FROM settings WHERE key='announcement'").first();
    let data = { id:'announcement', text:'', enabled:false };
    if (row?.value) { try { data = { ...data, ...JSON.parse(row.value) }; } catch (_) { data.text = row.value; } }
    return json(success(data), 200, { 'Cache-Control':'public, max-age=60' });
  } catch (_) { return serverError(); }
}
