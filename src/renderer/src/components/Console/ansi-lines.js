/**
 * Разбор ANSI-раскраски (node util.inspect: строки зелёные, числа красные,
 * …) в плоский список токенов { text, color } для безопасного рендера
 * спанами без v-html. Поддерживаются SGR-коды 30–37/90–97 (цвет текста),
 * 39 (сброс цвета) и 0 (полный сброс); прочее управляющее поведение — как
 * в эталоне (ansi-to-html), но без инъекции HTML.
 */
const ANSI_COLORS = {
  30: 'dim',
  31: 'red',
  32: 'green',
  33: 'yellow',
  34: 'blue',
  35: 'magenta',
  36: 'cyan',
  37: '',
  90: 'faint',
  91: 'red',
  92: 'green',
  93: 'yellow',
  94: 'blue',
  95: 'magenta',
  96: 'cyan',
  97: '',
}

export function ansiTokens(text) {
  const out = []
  let color = ''
  let last = 0
  const re = /\u001b\[(\d+)m/g
  let m
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), color })
    const code = Number(m[1])
    if (code === 0) color = ''
    else if (code === 39) color = ''
    else if (code in ANSI_COLORS) color = ANSI_COLORS[code]
    last = re.lastIndex
  }
  if (last < text.length) out.push({ text: text.slice(last), color })
  return out
}
