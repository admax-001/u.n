# Cloudflare Worker deployment

The project deploys as one Cloudflare Worker. The Worker serves the generated `dist/` files through Workers Static Assets and dispatches the existing `/api/*` routes to the handlers in `functions/`. The public URLs and page markup stay unchanged; API calls and HttpOnly cookies remain same-origin.

## Configure and deploy

1. Install Node.js 18 or newer, authenticate Wrangler, and build the current frontend:

   ```sh
   npx wrangler login
   npm run build
   ```

2. Create or select a D1 database. If creating a new one, update `database_name` and `database_id` in `wrangler.toml` to the values returned by Cloudflare. The Worker binding name must remain `DB`.

   ```sh
   npx wrangler d1 create nnn
   ```

3. Apply the repository migrations to that same database:

   ```sh
   npx wrangler d1 migrations apply nnn --remote
   ```

   The configured migrations directory is `migrations/`. Apply migrations before initializing an administrator.

4. Configure Worker secrets. Wrangler prompts for each value; do not put secrets in `wrangler.toml`, source, build output, or command-line arguments:

   ```sh
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put EDITOR_PASSWORD
   npx wrangler secret put EDITOR_SESSION_SECRET
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put GITHUB_OWNER
   npx wrangler secret put GITHUB_REPO
   ```

   `ADMIN_PASSWORD` is the single password entered at `/admin/` and must contain 8–256 characters. In this test-stage mode it also signs the session, so no separate `ADMIN_SESSION_SECRET` is required. D1 is still required for login rate limiting and admin APIs. For D1 account authentication, configure `ADMIN_SESSION_SECRET` with at least 32 characters. The editor credentials and GitHub values serve `/editor/`; they are distinct from `/admin/`. Set `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` only if using the OpenRouter AI provider. The config declares the Workers AI binding `AI`; configure `CF_AI_MODEL` if using that provider. `CLOUDFLARE_WORKER_DEPLOY_HOOK` is optional and only needed when Worker Builds does not already redeploy on GitHub commits.

   Optional Worker AI model and deploy hook secrets:

   ```sh
   npx wrangler secret put CF_AI_MODEL
   npx wrangler secret put CLOUDFLARE_WORKER_DEPLOY_HOOK
   ```

   If Worker Builds is not configured to redeploy on GitHub commits, optionally configure `CLOUDFLARE_WORKER_DEPLOY_HOOK` so editor publishing can trigger a deployment.

5. Deploy the Worker and its static assets:

   ```sh
   npm run deploy:worker
   ```

   The Worker entry point is `src/index.js`; Wrangler configuration declares the `ASSETS` static asset binding and the `DB` D1 binding. Do not run `wrangler pages deploy` for this single-Worker deployment.

Visit `/admin/` and enter the value configured as `ADMIN_PASSWORD`. The login is a single-password test-stage mode; it does not require creating a D1 admin account. The `/editor/` login uses `EDITOR_PASSWORD` and publishes through the configured GitHub repository.

## Admin capabilities and limitations

Admin CRUD, user accounts, site settings, built-in feature switches, health checks, and data export use the Worker API and D1. Media records are HTTPS URL metadata; uploads require configuring an object store such as R2. The plugin manager only controls the built-in feature components registered by this project; it does not install or execute arbitrary code.

## Troubleshooting

- `POST /api/v1/auth/login` returns `503`: verify `ADMIN_PASSWORD` (8–256 characters) is deployed to the active Worker environment. If the response mentions `migrations/0002_auth_attempts.sql`, verify the `DB` binding points to the intended D1 database and apply migrations there with `npx wrangler d1 migrations apply <DATABASE_NAME> --remote --config wrangler.toml`.
- Login returns `500`: verify the `DB` binding and that all migrations completed against that exact database.
- Login returns `401`: verify the `ADMIN_PASSWORD` secret in the active Worker environment.
- `/api/chat` reports that AI feature status is unavailable: verify the Worker `DB` binding and apply `migrations/0006_admin_system.sql` to that same database. This is separate from the Workers AI `AI` binding and model configuration required to generate answers.
- `/api/...` returns `404`: check that the deployed Worker uses `src/index.js` and the current Wrangler config.
- `/editor/` reports missing configuration: configure `EDITOR_PASSWORD` and `EDITOR_SESSION_SECRET`; article publishing additionally needs GitHub secrets and repository write permission.
