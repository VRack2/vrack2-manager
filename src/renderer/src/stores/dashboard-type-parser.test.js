import { describe, it, expect } from 'vitest'
import { DashboardTypeParser } from './dashboard-type-parser.js'

const parser = new DashboardTypeParser()

describe('DashboardTypeParser', () => {
  it('parses primitives as-is', () => {
    expect(parser.parse('string')).toEqual({ kind: 'string' })
    expect(parser.parse('number')).toEqual({ kind: 'number' })
    expect(parser.parse('boolean')).toEqual({ kind: 'boolean' })
  })

  it('parses semantic names', () => {
    expect(parser.parse('discrete')).toEqual({ kind: 'discrete' })
    expect(parser.parse('timestamp')).toEqual({ kind: 'timestamp' })
    expect(parser.parse('counter')).toEqual({ kind: 'counter' })
  })

  it('is case-insensitive and trims whitespace', () => {
    expect(parser.parse(' Counter ')).toEqual({ kind: 'counter' })
    expect(parser.parse('TIMESTAMP')).toEqual({ kind: 'timestamp' })
  })

  it('parses gauge with 2 slots (scale only, no thresholds)', () => {
    expect(parser.parse('gauge<0:100>')).toEqual({ kind: 'gauge', min: 0, max: 100, low: null, high: null })
  })

  it('parses gauge with 4 slots including negatives and fractions', () => {
    expect(parser.parse('gauge<-10:50:0:40.5>')).toEqual({
      kind: 'gauge',
      min: -10,
      max: 50,
      low: 0,
      high: 40.5
    })
  })

  it('rejects gauges with 1 or 3 slots, empty or non-numeric slots', () => {
    expect(parser.parse('gauge<0>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:100:50>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:abc:1:2>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:100:>')).toEqual({ kind: 'auto' })
  })

  it('bare gauge without brackets is unknown → auto', () => {
    expect(parser.parse('gauge')).toEqual({ kind: 'auto' })
  })

  it('unknown names and containers degrade to auto', () => {
    expect(parser.parse('weird')).toEqual({ kind: 'auto' })
    expect(parser.parse('Array<number>')).toEqual({ kind: 'auto' })
    expect(parser.parse('Record<string,number>')).toEqual({ kind: 'auto' })
    expect(parser.parse('{ key: number }')).toEqual({ kind: 'auto' })
    expect(parser.parse('string|number')).toEqual({ kind: 'auto' })
  })

  it('empty, null and non-string input → auto', () => {
    expect(parser.parse('')).toEqual({ kind: 'auto' })
    expect(parser.parse('   ')).toEqual({ kind: 'auto' })
    expect(parser.parse(null)).toEqual({ kind: 'auto' })
    expect(parser.parse(undefined)).toEqual({ kind: 'auto' })
    expect(parser.parse(42)).toEqual({ kind: 'auto' })
  })
})