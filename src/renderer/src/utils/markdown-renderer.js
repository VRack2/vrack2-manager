// Минимальный рендерер Markdown (без внешних зависимостей): документация
// вендоров VRack2 приходит в markdown, а показывать её «сырым текстом» нельзя.
// Блоки: заголовки (с id по GitHub-якорям), fenced-код, GFM-таблицы с
// выравниванием (:---:), цитаты, списки (вложенность через 2 пробела),
// горизонтальные линии, абзацы.
// Инлайн: `код`, **жирный**, *курсив*, [ссылки](http|https|#якорь).
// Экранирование HTML — до преобразований, unsafe-схемы ссылок отбрасываются.
export class MarkdownRenderer {
  slug(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\-_ ]+/gu, '')
      .trim()
      .replace(/\s/g, '-')
  }

  html(source) {
    const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n')
    return this.blocks(lines).join('\n')
  }

  blocks(lines) {
    const out = []
    let i = 0
    while (i < lines.length) {
      const line = lines[i]
      if (!line.trim()) {
        i++
        continue
      }
      const fence = line.match(/^\s*```(\S*)\s*$/)
      if (fence) {
        const body = []
        i++
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(lines[i++])
        i++
        out.push(`<pre class="md__pre"><code>${this.escape(body.join('\n'))}</code></pre>`)
        continue
      }
      const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
      if (heading) {
        const level = heading[1].length
        const content = heading[2]
        out.push(`<h${level} class="md__h md__h${level}" id="${this.slug(content)}">${this.inline(content)}</h${level}>`)
        i++
        continue
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        out.push('<hr class="md__hr" />')
        i++
        continue
      }
      if (/^\s*>/.test(line)) {
        const inner = []
        while (i < lines.length && /^\s*>/.test(lines[i])) inner.push(lines[i++].replace(/^\s*> ?/, ''))
        out.push(`<blockquote class="md__quote">${this.blocks(inner).join('\n')}</blockquote>`)
        continue
      }
      if (/^\s*[-*+]\s+/.test(line)) {
        out.push(this.list(lines.slice(i), (l) => /^\s*[-*+]\s+/, 'ul'))
        while (i < lines.length && /^\s*(?:[-*+]\s+|\s\s+\S)/.test(lines[i]) && lines[i].trim()) i++
        continue
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        out.push(this.list(lines.slice(i), (l) => /^\s*\d+[.)]\s+/, 'ol'))
        while (i < lines.length && /^\s*(?:\d+[.)]\s+|\s\s+\S)/.test(lines[i]) && lines[i].trim()) i++
        continue
      }
      // GFM-таблица: строка с | + отделительная строка |---|:--:| под ней.
      if (this.isTableStart(lines, i)) {
        const res = this.table(lines, i)
        out.push(res.html)
        i = res.next
        continue
      }
      const para = []
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^\s*(```|#{1,6}\s|>|[-*+]\s|\d+[.)]\s)/.test(lines[i]) &&
        !/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]) &&
        !this.isTableStart(lines, i)
      ) {
        para.push(lines[i++].trim())
      }
      out.push(`<p class="md__p">${this.inline(para.join(' '))}</p>`)
    }
    return out
  }

  // Ячейки строки таблицы: split по | вне inline-кода, \| — экранированныйpipe.
  splitCells(line) {
    const s = line.trim()
    const cells = []
    let cur = ''
    let inCode = false
    for (let k = 0; k < s.length; k++) {
      const ch = s[k]
      if (ch === '`') inCode = !inCode
      if (ch === '\\' && s[k + 1] === '|') {
        cur += '|'
        k++
        continue
      }
      if (ch === '|' && !inCode) {
        cells.push(cur)
        cur = ''
        continue
      }
      cur += ch
    }
    cells.push(cur)
    if (cells.length && !cells[0].trim()) cells.shift()
    if (cells.length && !cells[cells.length - 1].trim()) cells.pop()
    return cells.map((c) => c.trim())
  }

  delimiterAligns(line) {
    if (!line || !line.includes('|') || !line.includes('-')) return null
    const cells = this.splitCells(line)
    if (!cells.length) return null
    if (!cells.every((c) => /^:?-{1,}:?$/.test(c))) return null
    return cells.map((c) => {
      const left = c.startsWith(':')
      const right = c.endsWith(':')
      if (left && right) return 'center'
      if (right) return 'right'
      if (left) return 'left'
      return ''
    })
  }

  isTableStart(lines, i) {
    return Boolean(lines[i] && lines[i].includes('|') && this.delimiterAligns(lines[i + 1]))
  }

  table(lines, i) {
    const aligns = this.delimiterAligns(lines[i + 1])
    const header = this.splitCells(lines[i])
    let j = i + 2
    const body = []
    while (j < lines.length && lines[j].trim() && lines[j].includes('|')) body.push(this.splitCells(lines[j++]))
    const width = Math.max(header.length, ...body.map((r) => r.length))
    const fit = (r) => Array.from({ length: width }, (_, k) => r[k] ?? '')
    const cls = (base, k) => (aligns[k] ? `${base} md__td--${aligns[k]}` : base)
    const head = fit(header)
      .map((c, k) => `<th class="${cls('md__th', k)}">${this.inline(c)}</th>`)
      .join('')
    const rows = body
      .map(
        (r) =>
          `<tr class="md__tr">${fit(r)
            .map((c, k) => `<td class="${cls('md__td', k)}">${this.inline(c)}</td>`)
            .join('')}</tr>`
      )
      .join('\n')
    const html = `<div class="md__scroll"><table class="md__table"><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table></div>`
    return { html, next: j }
  }

  list(lines, isItem, tag) {
    const indentOf = (l) => Math.floor((l.match(/^\s*/)?.[0].length || 0) / 2)
    const base = indentOf(lines.find(isItem) || '')
    const items = []
    let idx = 0
    while (idx < lines.length) {
      const line = lines[idx]
      if (!line.trim() || (!isItem(line) && indentOf(line) <= base)) break
      if (isItem(line) && indentOf(line) === base) {
        items.push([line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')])
        idx++
      } else if (isItem(line) && indentOf(line) > base) {
        const start = idx
        while (idx < lines.length && lines[idx].trim() && indentOf(lines[idx]) > base) idx++
        const last = items[items.length - 1]
        if (last) last.push(this.blocks(lines.slice(start, idx).map((l) => l.replace(/^ {2,}/, ''))).join('\n'))
      } else if (items.length) {
        const last = items[items.length - 1]
        if (last) last.push(line.trim())
        idx++
      } else {
        break
      }
    }
    const rendered = items
      .map((parts) => {
        const text = parts.filter((p) => !p.startsWith('<')).join(' ')
        const nested = parts.filter((p) => p.startsWith('<')).join('\n')
        return `<li class="md__li">${this.inline(text)}${nested ? '\n' + nested : ''}</li>`
      })
      .join('\n')
    return `<${tag} class="md__list">\n${rendered}\n</${tag}>`
  }

  inline(text) {
    let s = this.escape(text)
    const codes = []
    s = s.replace(/`([^`\n]+)`/g, (_, c) => {
      codes.push(c)
      return `\u0000${codes.length - 1}\u0000`
    })
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt) => `<span class="md__img">${alt || ''}</span>`)
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      if (!/^(https?:|\/|#)/i.test(url)) return m
      const safe = /^#/.test(url) ? `#${this.slug(decodeURIComponent(url.slice(1)))}` : this.escapeAttr(url)
      return `<a class="md__link" href="${safe}"${/^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`
    })
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong class="md__strong">$1</strong>')
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?![*\w])/g, '$1<em class="md__em">$2</em>')
    s = s.replace(/(^|[^_\w])_([^_\n]+)_(?![_\w])/g, '$1<em class="md__em">$2</em>')
    s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => `<code class="md__code">${codes[Number(n)]}</code>`)
    return s
  }

  escape(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }

  escapeAttr(url) {
    return this.escape(url).replace(/"/g, '&quot;')
  }
}
