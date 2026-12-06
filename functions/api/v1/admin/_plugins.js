'use strict';

import { requireDb } from '../auth/_auth.js';

export async function featureEnabled(env, slug) {
  const plugin = await requireDb(env).prepare('SELECT enabled FROM plugins WHERE slug = ?').bind(slug).first();
  if (!plugin) throw new Error(`Plugin ${slug} is not registered; apply the admin system migration.`);
  return Boolean(plugin.enabled);
}
