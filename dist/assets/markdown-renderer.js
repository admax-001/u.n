'use strict';

(function () {
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);

  function httpsUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      return url.href;
    } catch (_) { return null; }
  }

  function videoMarkup(rawUrl) {
    const safe = httpsUrl(rawUrl);
    if (!safe) return escapeHtml(rawUrl);
    const url = new URL(safe);
    const path = url.pathname.toLowerCase();
    if (/\.(mp4|webm|ogv)$/.test(path)) return `<video controls preload="metadata" playsinline src="${escapeHtml(safe)}">您的浏览器不支持视频播放。<a href="${escapeHtml(safe)}" rel="noopener noreferrer">打开视频</a></video>`;
    const host = url.hostname.toLowerCase();
    if (['youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com', 'vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) {
      return `<a class="media-embed-link" href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">在视频平台打开 ↗</a>`;
    }
    return `<a class="media-embed-link" href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">打开视频链接 ↗</a>`;
  }

  function audioMarkup(rawUrl) {
    const safe = httpsUrl(rawUrl);
    if (!safe) return escapeHtml(rawUrl);
    if (!/\.(mp3|m4a|aac|wav|ogg|oga)(?:$|[?#])/i.test(safe)) return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">播放音频 ↗</a>`;
    return `<audio controls preload="metadata" src="${escapeHtml(safe)}">您的浏览器不支持音频播放。<a href="${escapeHtml(safe)}" rel="noopener noreferrer">打开音频</a></audio>`;
  }

  function inlineMarkdown(value) {
    let text = escapeHtml(value);
    text = text.replace(/!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g, (whole, alt, rawUrl) => {
      const safe = httpsUrl(rawUrl);
      return safe ? `<img src="${escapeHtml(safe)}" alt="${alt}" loading="lazy" decoding="async">` : whole;
    });
    text = text.replace(/\[video\]\((https:\/\/[^\s)]+)\)/gi, (whole, url) => videoMarkup(url));
    text = text.replace(/\[audio\]\((https:\/\/[^\s)]+)\)/gi, (whole, url) => audioMarkup(url));
    text = text.replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, (whole, label, rawUrl) => {
        const safe = httpsUrl(rawUrl);
        return safe ? `<a href="${escapeHtml(safe)}" rel="noopener noreferrer">${label}</a>` : whole;
      });
    return text;
  }

  function renderMarkdown(source) {
    return String(source || '').replace(/\r/g, '').split(/\n\s*\n/).map(block => {
      const text = block.trim();
      if (!text) return '';
      if (/^```/.test(text)) {
        const code = text.replace(/^```[^\n]*\n?/, '').replace(/\n?```$/, '');
        return `<pre><code>${escapeHtml(code)}</code></pre>`;
      }
      const media = text.match(/^\[(video|audio)\]\((https:\/\/[^\s)]+)\)$/i);
      if (media) return media[1].toLowerCase() === 'video' ? videoMarkup(media[2]) : audioMarkup(media[2]);
      const heading = text.match(/^(#{1,3})\s+(.+)$/);
      if (heading) return `<h${heading[1].length}>${inlineMarkdown(heading[2])}</h${heading[1].length}>`;
      if (/^[-*]\s/m.test(text)) return `<ul>${text.split('\n').map(line => line.match(/^[-*]\s+(.+)/)).filter(Boolean).map(match => `<li>${inlineMarkdown(match[1])}</li>`).join('')}</ul>`;
      if (/^>\s?/.test(text)) return `<blockquote>${inlineMarkdown(text.replace(/^>\s?/gm, ''))}</blockquote>`;
      return `<p>${inlineMarkdown(text).replace(/\n/g, '<br>')}</p>`;
    }).join('\n');
  }

  window.CanvasMarkdown = Object.freeze({ render: renderMarkdown, httpsUrl });
})();
