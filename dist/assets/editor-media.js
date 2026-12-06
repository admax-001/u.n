'use strict';

(function () {
  const textarea = document.getElementById('markdown-body');
  const preview = document.getElementById('markdown-preview');
  if (!textarea || !preview) return;

  const validHttps = value => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href.replace(/[()]/g, char => encodeURIComponent(char)) : null;
    } catch (_) { return null; }
  };
  const mediaKind = value => {
    const url = new URL(value);
    if (/\.(png|jpe?g|gif|webp|avif|svg)(?:$|[?#])/i.test(url.href)) return 'image';
    if (/\.(mp4|webm|ogv)(?:$|[?#])/i.test(url.href) || ['youtube.com','www.youtube.com','m.youtube.com','youtu.be','vimeo.com','www.vimeo.com','player.vimeo.com'].includes(url.hostname.toLowerCase())) return 'video';
    if (/\.(mp3|m4a|aac|wav|ogg|oga)(?:$|[?#])/i.test(url.href)) return 'audio';
    return 'link';
  };
  function insert(value) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    textarea.setRangeText(value, start, end, 'select');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();
  }
  function insertUrl(raw, requestedKind) {
    const safe = validHttps(raw.trim());
    if (!safe) { window.alert('只支持有效的 HTTPS 链接。'); return false; }
    const kind = requestedKind || mediaKind(safe);
    if (kind === 'image') insert(`![图片](${safe})`);
    else if (kind === 'video') insert(`[video](${safe})`);
    else if (kind === 'audio') insert(`[audio](${safe})`);
    else insert(`[链接](${safe})`);
    return true;
  }

  textarea.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain')?.trim();
    if (!text || /\s/.test(text)) return;
    let url;
    try { url = new URL(text); } catch (_) { return; }
    if (url.protocol !== 'https:') {
      event.preventDefault();
      window.alert('媒体链接必须使用 HTTPS。');
      return;
    }
    event.preventDefault();
    insertUrl(url.href);
  });

  const toolbar = document.querySelector('.markdown-toolbar > div');
  if (toolbar) {
    for (const [kind, label] of [['image','插入图片链接'],['video','插入视频链接'],['audio','插入音频链接']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        const value = window.prompt(`粘贴 HTTPS ${label.replace('插入','').replace('链接','')}地址：`);
        if (value) insertUrl(value, kind);
      });
      toolbar.append(button);
    }
  }

  function renderPreview() {
    if (window.CanvasMarkdown?.render) preview.innerHTML = window.CanvasMarkdown.render(textarea.value) || '<p class="preview-empty">预览会显示在这里。</p>';
  }
  textarea.addEventListener('input', renderPreview);
  renderPreview();
})();
