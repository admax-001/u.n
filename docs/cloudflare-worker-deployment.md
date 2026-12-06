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
   npx wrangler secret put ADMIN_SESSION_SECRET
   npx wrangler secret put ADMIN_BOOTSTRAP_TOKEN
   npx wrangler secret put EDITOR_PASSWORD
   npx wrangler secret put EDITOR_SESSION_SECRET
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put GITHUB_OWNER
   npx wrangler secret put GITHUB_REPO
   ```

   `ADMIN_SESSION_SECRET` must contain at least 32 characters. `ADMIN_BOOTSTRAP_TOKEN` is one-time setup only. The editor credentials and GitHub values serve `/editor/`; they are distinct from the `/admin/` account credentials. Set `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` only if using the OpenRouter AI provider. The config declares the Workers AI binding `AI`; configure `CF_AI_MODEL` if using that provider. `CLOUDFLARE_WORKER_DEPLOY_HOOK` is optional and only needed when Worker Builds does not already redeploy on GitHub commits.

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

## Initialize the admin account

Use the deployed Worker origin over HTTPS. Submit a same-origin `POST /api/v1/auth/bootstrap` request with:

- `Authorization: Bearer <ADMIN_BOOTSTRAP_TOKEN>`
- JSON body `{"username":"...","password":"..."}`

The endpoint creates the first admin in the bound D1 database and sets the session cookie. After successful initialization, remove the bootstrap secret:

```sh
npx wrangler secret delete ADMIN_BOOTSTRAP_TOKEN
```

Then visit `/admin/` and log in with the account just created. The `/editor/` login uses `EDITOR_PASSWORD` and publishes through the configured GitHub repository; it does not use the D1 admin password.

## Admin capabilities and limitations

Admin CRUD, user accounts, site settings, built-in feature switches, health checks, and data export use the Worker API and D1. Media records are HTTPS URL metadata; uploads require configuring an object store such as R2. The plugin manager only controls the built-in feature components registered by this project; it does not install or execute arbitrary code.

## Troubleshooting

- `POST /api/v1/auth/login` returns `503`: verify `ADMIN_SESSION_SECRET`, its 32-character minimum, and that the secret was deployed to the same Worker environment.
- Login returns `500`: verify the `DB` binding and that all migrations completed against that exact database.
- Login returns `401`: bootstrap the admin if this database is new, or verify its username/password.
- `/api/...` returns `404`: check that the deployed Worker uses `src/index.js` and the current Wrangler config.
- `/editor/` reports missing configuration: configure `EDITOR_PASSWORD` and `EDITOR_SESSION_SECRET`; article publishing additionally needs GitHub secrets and repository write permission.
