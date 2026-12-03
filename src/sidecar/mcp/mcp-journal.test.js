// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { McpJournal } from './mcp-journal.js'

describe('McpJournal', () => {
  it('adds entries newest-first and assigns ids', () => {
    const j = new McpJournal()
    j.add({ tool: 'a', args: { x: 1 }, ok: true, summary: 'done' })
    j.add({ tool: 'b', args: null, ok: false, summary: 'boom' })
    const items = j.entries()
    expect(items.map((e) => e.tool)).toEqual(['b', 'a'])
    expect(items[0].ok).toBe(false)
    expect(items[0].summary).toBe('boom')
    expect(items[1].id).toBeLessThan(items[0].id)
    expect(items[0].time).toBeGreaterThan(0)
  })

  it('caps the ring at max keeping the newest', () => {
    const j = new McpJournal(3)
    for (let i = 0; i < 5; i++) j.add({ tool: 't' + i })
    expect(j.entries().map((e) => e.tool)).toEqual(['t4', 't3', 't2'])
  })

  it('truncates long summaries', () => {
    const j = new McpJournal()
    const e = j.add({ tool: 'x', summary: 'z'.repeat(2000) })
    expect(e.summary.length).toBeLessThanOrEqual(800)
  })

  it('clear empties the journal', () => {
    const j = new McpJournal()
    j.add({ tool: 'a' })
    j.clear()
    expect(j.entries()).toHaveLength(0)
  })
})
