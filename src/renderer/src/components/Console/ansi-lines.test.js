import { describe, it, expect } from 'vitest'
import { ansiTokens } from './ansi-lines.js'

describe('ansiTokens (разбор ANSI для захвата порта)', () => {
  it('plain text → one uncolored token', () => {
    expect(ansiTokens('just text')).toEqual([{ text: 'just text', color: '' }])
  })

  it('splits green string chunks like node util.inspect output', () => {
    const tokens = ansiTokens("method: \u001b[32m'GET'\u001b[39m, ok")
    expect(tokens).toEqual([
      { text: "method: ", color: '' },
      { text: "'GET'", color: 'green' },
      { text: ', ok', color: '' },
    ])
  })

  it('bright codes map to the same palette, 0 resets color', () => {
    const tokens = ansiTokens('\u001b[31m1\u001b[0m\u001b[92m2\u001b[39mx')
    expect(tokens).toEqual([
      { text: '1', color: 'red' },
      { text: '2', color: 'green' },
      { text: 'x', color: '' },
    ])
  })

  it('strips unknown SGR codes keeping text intact', () => {
    const tokens = ansiTokens('\u001b[1mbold\u001b[22m plain')
    expect(tokens.map((t) => t.text).join('')).toBe('bold plain')
  })
})
