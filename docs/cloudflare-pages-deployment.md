# Legacy: Cloudflare Pages deployment

此文档仅供仍在使用旧 Pages 项目的部署参考。当前推荐部署方式是 Cloudflare Worker + Static Assets；请使用 [Worker 部署说明](./cloudflare-worker-deployment.md)。Pages 项目中的 D1 与 Worker 的 D1 绑定是独立配置。

## Cloudflare Pages 项目设置

在 Cloudflare Dashboard 创建或选择 Pages 项目并连接此仓库：

- Framework preset：None
- Build command：`npm run build`
- Build output directory：`dist`
- Root directory：仓库根目录

Pages 的 Git 集成会在构建成功后自动发布，不需要单独填写 Worker deploy command。Wrangler 配置中 `pages_build_output_dir = "./dist"` 用于标明 Pages 输出目录。

## 手动部署

先构建，再部署到已经存在的 Pages 项目：

```sh
npm run build
CLOUDFLARE_PAGES_PROJECT=<现有 Pages 项目名> npm run deploy:pages
```

可选设置 `CLOUDFLARE_PAGES_BRANCH`，默认值为 `main`。此命令等价于 `wrangler pages deploy dist --project-name <项目名> --branch <分支>`，不会创建 Pages 项目。登录可使用 `npx wrangler login`，或在 CI 配置 `CLOUDFLARE_API_TOKEN`。

## D1 与管理员登录绑定

在 Pages 项目的 **Settings → Functions → D1 database bindings** 添加 D1 数据库绑定，变量名必须是 `DB`，并选择实际的生产数据库。仓库不会提交数据库 ID 占位值；Pages 项目设置是生产绑定的来源。

在 **Settings → Variables and Secrets** 为 Production（以及需要时的 Preview）配置服务端 secrets：

- `ADMIN_SESSION_SECRET`：至少 32 个随机字符。
- `ADMIN_BOOTSTRAP_TOKEN`：仅用于一次性初始化管理员；初始化成功后立即删除或轮换。
- 按实际功能配置 `EDITOR_PASSWORD`、`EDITOR_SESSION_SECRET`、GitHub API token 等其他后端 secrets。

将 `migrations/` 中适用于当前代码版本的 SQL 迁移按序应用到同一个 D1 数据库。完成后，通过 HTTPS 同源调用 `POST /api/v1/auth/bootstrap` 初始化唯一管理员。后台登录入口为 `/admin/`。

> Pages Functions 绑定和 secrets 不会因为发布静态目录而自动创建；部署后请确认 Pages 项目确实有 `DB` 绑定并应用过迁移。不要把密钥放进 Git、`dist/` 或前端变量。
