# 管理员登录

后台提供测试阶段的单密码登录：`/admin/` 只显示一个密码框，密码直接与 Worker Secret `ADMIN_PASSWORD` 比对。不要把密码提交到源码、Git 或构建产物。

## 配置

在 Cloudflare Worker → Settings → Variables and Secrets 中设置：

- `ADMIN_PASSWORD`：8–256 个字符；测试阶段可使用测试密码，生产环境应使用强且唯一的密码。
- `ADMIN_SESSION_SECRET`：使用 D1 管理员账号登录时必需，至少 32 个字符。`ADMIN_PASSWORD` 单密码模式会以该密码派生会话签名密钥，不需要额外配置此项。

使用 Wrangler 配置 Secret：

```sh
npx wrangler secret put ADMIN_PASSWORD
```

若同时使用 D1 管理员账号登录，再配置：

```sh
npx wrangler secret put ADMIN_SESSION_SECRET
```

## 端点

- `POST /api/v1/auth/login`：使用 `{"password":"..."}` 登录，设置 HttpOnly Cookie。
- `GET /api/v1/auth/me`：验证当前会话。
- `POST /api/v1/auth/logout`：清除当前浏览器会话 Cookie。

密码由 Worker Secret 提供，不保存到账户表。会话为 HMAC-SHA-256 签名的 HttpOnly、SameSite=Strict Cookie，有效期 8 小时；更改 `ADMIN_PASSWORD` 会使旧会话失效。登录失败限流保存在 D1：每个经服务端哈希的来源 IP 每 15 分钟最多 8 次；原始 IP 不会写入数据库。D1 仍需正确绑定并应用迁移，以供限流和其他后台功能使用。单密码模式简化了测试配置，生产环境建议设置强密码并单独设置 `ADMIN_SESSION_SECRET`。

`/editor/` 使用独立的 `EDITOR_PASSWORD` 与 `EDITOR_SESSION_SECRET`，不影响 `/admin/`。
