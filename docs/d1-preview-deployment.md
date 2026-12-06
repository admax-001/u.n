# Cloudflare Worker D1 preview deployment and auth test

This procedure only targets a **preview** environment. Do not bind a disposable preview database to production. Cloudflare credentials and secrets are not available to repository build scripts; the commands below must be run by an authorized operator in their local terminal or Cloudflare dashboard.

## 1. Create and migrate a separate preview D1 database

```sh
npx wrangler login
npx wrangler d1 create nnn-preview
```

Record the returned `database_id` privately. Create the ignored local config copy `wrangler.preview.toml`, change its Worker name, `database_name`, and `database_id` to the preview values, then apply migrations and deploy:

```sh
cp wrangler.toml wrangler.preview.toml
npx wrangler d1 migrations apply nnn-preview --remote --config wrangler.preview.toml
npx wrangler deploy --config wrangler.preview.toml
```

The preview config must retain binding name `DB` and the same `migrations_dir`. Never point it at the production database.

## 2. Add preview-only secrets

Generate independent values locally and add them to the preview Worker:

```sh
openssl rand -base64 48
openssl rand -base64 48
```

```sh
npx wrangler secret put ADMIN_SESSION_SECRET --config wrangler.preview.toml
npx wrangler secret put ADMIN_BOOTSTRAP_TOKEN --config wrangler.preview.toml
```

Do not put these values in `wrangler.toml`, GitHub, source files, browser storage, or command-line arguments.

## 3. Deploy, bootstrap, and test auth

Deploy the preview Worker with its preview config, then use a disposable preview account. Supply credentials and the bootstrap token through temporary local environment variables; do not commit them. For example, in Bash:

```sh
read -r -p 'Preview origin (https://...): ' PREVIEW_ORIGIN
read -r -p 'Test username: ' ADMIN_TEST_USERNAME
read -r -s -p 'Test password: ' ADMIN_TEST_PASSWORD; echo
read -r -s -p 'Preview bootstrap token: ' ADMIN_BOOTSTRAP_TOKEN; echo
export PREVIEW_ORIGIN ADMIN_TEST_USERNAME ADMIN_TEST_PASSWORD ADMIN_BOOTSTRAP_TOKEN
node scripts/verify-admin-auth.mjs
unset ADMIN_TEST_PASSWORD ADMIN_BOOTSTRAP_TOKEN
```

The script sends the one-time bootstrap request, then checks login, the authenticated `/me` response, logout, and that `/me` rejects the session after logout. If bootstrap returns `409` because the preview administrator already exists, it proceeds to test login. It does not print the password or bootstrap token.

Expected checks:

- First bootstrap: HTTP 201; repeated bootstrap: HTTP 409.
- Login: HTTP 200 and a `canvas_admin` session cookie.
- `/me` with the cookie: HTTP 200 and the test username.
- Logout: HTTP 200; `/me` after logout: HTTP 401 with code `401001`.

After successful initialization, remove the preview `ADMIN_BOOTSTRAP_TOKEN` secret. Keep `ADMIN_SESSION_SECRET` configured.

## Scope and limitations

This procedure cannot create Cloudflare resources or run a remote preview test without the owner's Cloudflare account and credentials. Do not claim deployment succeeded until the script has run successfully against the actual preview URL.
