import { describe, it, expect } from 'vitest'
import { MarkdownRenderer } from './markdown-renderer.js'

const md = new MarkdownRenderer()

describe('MarkdownRenderer', () => {
  it('renders headings with GitHub-style anchor ids', () => {
    const out = md.html('## Организация связи\n\n# ConverterBus — устройство TCP-провайдера')
    expect(out).toContain('<h2 class="md__h md__h2" id="организация-связи">Организация связи</h2>')
    expect(out).toContain('id="converterbus--устройство-tcp-провайдера"')
  })

  it('renders paragraphs and inline styles', () => {
    const out = md.html('Пример **ConverterBus**, можно найти в `repo`.')
    expect(out).toContain('<p class="md__p">')
    expect(out).toContain('<strong class="md__strong">ConverterBus</strong>')
    expect(out).toContain('<code class="md__code">repo</code>')
  })

  it('renders unordered and ordered lists, nested by indentation', () => {
    const out = md.html('- один\n- два\n  - вложенный\n\n1. раз\n2. два')
    expect(out).toContain('<ul class="md__list">\n<li class="md__li">один</li>')
    expect(out).toContain('<li class="md__li">два\n<ul class="md__list">\n<li class="md__li">вложенный</li>')
    expect(out).toContain('<ol class="md__list">')
  })

  it('renders fenced code blocks with escaping', () => {
    const out = md.html('```json\n{ "a": "<b>" }\n```')
    expect(out).toContain('<pre class="md__pre"><code>{ "a": "&lt;b&gt;" }</code></pre>')
  })

  it('renders blockquotes and horizontal rules', () => {
    const out = md.html('> **Важно:** смотри доки.\n\n---\n')
    expect(out).toContain('<blockquote class="md__quote">')
    expect(out).toContain('<hr class="md__hr" />')
  })

  it('links: http opens in new tab, anchors get slugs, unsafe schemes dropped', () => {
    const out = md.html('[modbus](https://github.com/VRack2/vrack2-modbus) и [О связи](#организация-связи) и [x](javascript:alert(1))')
    expect(out).toContain('<a class="md__link" href="https://github.com/VRack2/vrack2-modbus" target="_blank" rel="noopener">modbus</a>')
    expect(out).toContain('<a class="md__link" href="#организация-связи">О связи</a>')
    expect(out).toContain('[x](javascript:alert(1))')
  })

  it('renders nested TOC with anchor links at any document position', () => {
    const out = md.html('# Заголовок\n\n- [A](#a)\n  - [A.1](#a1)\n\n## A\n')
    expect(out).toContain('<a class="md__link" href="#a">A</a>')
    expect(out).toContain('<li class="md__li"><a class="md__link" href="#a1">A.1</a></li>')
    expect(out).not.toMatch(/<ul class="md__list">\s*<\/ul>/)
  })

  it('escapes raw HTML', () => {
    const out = md.html('<img src=x onerror=alert(1)> текст')
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(out).not.toContain('<img')
  })

  it('renders GFM tables with header, alignment and inline cells', () => {
    const out = md.html('| Порт | Тип | Что |\n|------|:---:|------:|\n| `in1` | ди | **сухой контакт** |\n')
    expect(out).toContain('<table class="md__table">')
    expect(out).toContain('<th class="md__th">Порт</th>')
    expect(out).toContain('<th class="md__th md__td--center">Тип</th>')
    expect(out).toContain('<th class="md__th md__td--right">Что</th>')
    expect(out).toContain('<td class="md__td"><code class="md__code">in1</code></td>')
    expect(out).toContain('<td class="md__td md__td--center">ди</td>')
    expect(out).toContain('<strong class="md__strong">сухой контакт</strong>')
    expect(out).not.toContain('<p class="md__p">|')
  })

  it('table ends at a blank line; following text is a new block', () => {
    const out = md.html('| a | b |\n|---|---|\n| 1 | 2 |\n\nпосле таблицы')
    expect(out).toContain('<td class="md__td">2</td>')
    expect(out).toContain('<p class="md__p">после таблицы</p>')
  })

  it('a paragraph stops before an upcoming table start', () => {
    const out = md.html('Порт описан ниже.\n| a | b |\n|---|---|\n| 1 | 2 |')
    expect(out).toContain('<p class="md__p">Порт описан ниже.</p>')
    expect(out).toContain('<table class="md__table">')
  })

  it('renders plain text without markdown as a single paragraph', () => {
    const out = md.html('Просто описание устройства.')
    expect(out).toBe('<p class="md__p">Просто описание устройства.</p>')
  })
})
