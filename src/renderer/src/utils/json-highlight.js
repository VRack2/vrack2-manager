/**
 * Syntax highlighter for JSON payloads (shared: journal, actions, details).
 *
 * Pretty-prints a value as JSON and wraps tokens in spans styled by the
 * single token palette in styles/json-tokens.css (.jrn-tk-*). Input is
 * HTML-escaped first, so the result is safe for v-html.
 */
const escapeHtml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const TOKEN_RE =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],]/g;

export class JsonHighlighter {
  /** Highlighted HTML for a payload value (strings render as plain text). */
  html(value) {
    if (typeof value === 'string') return escapeHtml(value);
    let json;
    try {
      json = JSON.stringify(value, null, 2);
    } catch {
      return escapeHtml(String(value));
    }
    if (json === undefined) return escapeHtml(String(value));
    return escapeHtml(json).replace(TOKEN_RE, (m, str, colon) => {
      if (str) {
        return colon
          ? `<span class="jrn-tk-key">${str}</span>${colon}`
          : `<span class="jrn-tk-str">${str}</span>`;
      }
      if (m === 'true' || m === 'false') return `<span class="jrn-tk-bool">${m}</span>`;
      if (m === 'null') return '<span class="jrn-tk-null">null</span>';
      if (/^[{}[\],]$/.test(m)) return `<span class="jrn-tk-punc">${m}</span>`;
      return `<span class="jrn-tk-num">${m}</span>`;
    });
  }
}
