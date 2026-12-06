DROP INDEX IF EXISTS idx_admin_users_single_admin;

CREATE TABLE IF NOT EXISTS plugins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO plugins (slug, name, description, enabled) VALUES
  ('ai-assistant', 'AI 阅读助手', '首页问答、摘要与阅读路径功能。', 1),
  ('announcement-banner', '站点公告', '公开站点公告栏及后台公告管理。', 1),
  ('markdown-editor', 'Markdown 编辑器', '受保护的编辑器和 GitHub 文章发布流程。', 1);
