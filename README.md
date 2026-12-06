# Canvas — a blog you can explore

A zero-dependency, static-first personal blog with an interactive article canvas. Built with Node.js, HTML, CSS, and vanilla JavaScript; the generated `dist/` folder is served by a Cloudflare Worker using Workers Static Assets.

## Run locally

```sh
npm run build
npx serve dist
```

Open `dist/index.html` directly if you only need to inspect the generated page. All article text is rendered into static HTML; JavaScript enhances canvas navigation and discovery.

## Cloudflare Worker deployment and admin

The Worker serves the generated `dist/` files and routes `/api/*` requests through the project backend. Build and deploy with:

```sh
npm run build
npm run deploy:worker
```

Configure D1 binding `DB`, apply the SQL migrations, and set Worker secrets before use. See the [Worker setup, admin initialization, and troubleshooting guide](docs/cloudflare-worker-deployment.md).

The admin login page is available at `/admin/` after deployment. Initialize the first administrator with `ADMIN_BOOTSTRAP_TOKEN`; remove the token after setup. Admin user management, content modules, site settings, feature switches, tools, and maintenance use the Worker API and D1.

## In-site Markdown editor

Open `/editor/` to create or edit Markdown posts, fill in title/date/tags/summary/slug front matter, and see a live preview. Drafts are stored in that browser's `localStorage`; publishing uses the Worker API and configured GitHub repository.

## Write a post manually

Add a Markdown file under `content/posts/` with YAML-like front matter:

```md
---
title: Your article title
date: 2026-11-26
tags: [Design, Notes]
summary: A short description for the canvas card.
---

Your article text...
```

Then run `npm run build`. The builder emits the home page, individual `/blog/<slug>/` pages, inline canvas data, and static assets into `dist/`.

## Interactions

- Drag empty canvas space to pan; use the wheel to zoom around the pointer; drag cards to rearrange them.
- Search the canvas from the prompt, toolbar, or `/搜索` command. Use `/摘要`, `/关联`, or `/路径` to explore articles.
- Type `@` to cite an article as context. Choose 问答, 对照, or 路径 from the mode pill.
- Visit `/editor/` to write Markdown, preview it, save a local draft, or publish through the configured backend.
- First-visit tips and read markers are stored locally in the browser.
