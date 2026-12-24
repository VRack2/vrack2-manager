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
    expect(parser.parse('gauge<0:100>')).toEqual({
      kind: 'gauge',
      min: 0,
      max: 100,
      low: null,
      high: null,
      lowSet: false,
      highSet: false
    })
  })

  it('parses gauge with 4 slots including negatives and fractions', () => {
    expect(parser.parse('gauge<-10:50:0:40.5>')).toEqual({
      kind: 'gauge',
      min: -10,
      max: 50,
      low: 0,
      high: 40.5,
      lowSet: true,
      highSet: true
    })
  })

  it('rejects gauges with 1 or 3 slots, empty or non-numeric slots', () => {
    expect(parser.parse('gauge<0>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:100:50>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:abc:1:2>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:100:>')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:10:x:9>')).toEqual({ kind: 'auto' })
  })

  it('empty low/high slot in a 4-slot gauge defaults to the scale edge, not set', () => {
    expect(parser.parse('gauge<0:10::9>')).toEqual({
      kind: 'gauge',
      min: 0,
      max: 10,
      low: 0,
      high: 9,
      lowSet: false,
      highSet: true
    })
    expect(parser.parse('gauge<0:10:2:>')).toEqual({
      kind: 'gauge',
      min: 0,
      max: 10,
      low: 2,
      high: 10,
      lowSet: true,
      highSet: false
    })
    expect(parser.parse('gauge<0:10::>')).toEqual({
      kind: 'gauge',
      min: 0,
      max: 10,
      low: 0,
      high: 10,
      lowSet: false,
      highSet: false
    })
  })

  it('bare gauge without brackets is unknown → auto', () => {
    expect(parser.parse('gauge')).toEqual({ kind: 'auto' })
  })

  it('unknown names degrade to auto', () => {
    expect(parser.parse('weird')).toEqual({ kind: 'auto' })
    expect(parser.parse('string|number')).toEqual({ kind: 'auto' })
    expect(parser.parse('gauge<0:100>extra')).toEqual({ kind: 'auto' })
  })

  it('parses containers with scalar inner types', () => {
    expect(parser.parse('Array<number>')).toEqual({ kind: 'array', inner: { kind: 'number' } })
    expect(parser.parse('array<discrete>')).toEqual({ kind: 'array', inner: { kind: 'discrete' } })
    expect(parser.parse('Record<string,number>')).toEqual({ kind: 'record', inner: { kind: 'number' } })
    expect(parser.parse('record<string, timestamp>')).toEqual({ kind: 'record', inner: { kind: 'timestamp' } })
  })

  it('parses object literals with typed fields', () => {
    expect(parser.parse('{ name: string, at: timestamp }')).toEqual({
      kind: 'object',
      fields: [
        { name: 'name', type: { kind: 'string' } },
        { name: 'at', type: { kind: 'timestamp' } }
      ]
    })
  })

  it('parses nesting of arbitrary depth', () => {
    expect(parser.parse('Array<Array<number>>')).toEqual({
      kind: 'array',
      inner: { kind: 'array', inner: { kind: 'number' } }
    })
    expect(parser.parse('Record<string, gauge<0:10:0:9>>')).toEqual({
      kind: 'record',
      inner: { kind: 'gauge', min: 0, max: 10, low: 0, high: 9, lowSet: true, highSet: true }
    })
    expect(parser.parse('Array<{ name: string, at: timestamp }>')).toEqual({
      kind: 'array',
      inner: {
        kind: 'object',
        fields: [
          { name: 'name', type: { kind: 'string' } },
          { name: 'at', type: { kind: 'timestamp' } }
        ]
      }
    })
    expect(parser.parse('Record<string, Record<string, number>>')).toEqual({
      kind: 'record',
      inner: { kind: 'record', inner: { kind: 'number' } }
    })
  })

  it('malformed containers degrade to auto', () => {
    expect(parser.parse('Array<')).toEqual({ kind: 'auto' })
    expect(parser.parse('Array<number')).toEqual({ kind: 'auto' })
    expect(parser.parse('Array<>')).toEqual({ kind: 'auto' })
    expect(parser.parse('Array<number,string>')).toEqual({ kind: 'auto' })
    expect(parser.parse('Record<number,number>')).toEqual({ kind: 'auto' })
    expect(parser.parse('Record<string number>')).toEqual({ kind: 'auto' })
    expect(parser.parse('Record<string,number')).toEqual({ kind: 'auto' })
    expect(parser.parse('{ name: string')).toEqual({ kind: 'auto' })
    expect(parser.parse('{ name string }')).toEqual({ kind: 'auto' })
    expect(parser.parse('{}')).toEqual({ kind: 'auto' })
  })

  it('unknown inner name degrades the whole container to auto', () => {
    expect(parser.parse('Array<weird>')).toEqual({ kind: 'auto' })
    expect(parser.parse('Record<string, weird>')).toEqual({ kind: 'auto' })
    expect(parser.parse('{ a: number, b: weird }')).toEqual({ kind: 'auto' })
  })

  it('empty, null and non-string input → auto', () => {
    expect(parser.parse('')).toEqual({ kind: 'auto' })
    expect(parser.parse('   ')).toEqual({ kind: 'auto' })
    expect(parser.parse(null)).toEqual({ kind: 'auto' })
    expect(parser.parse(undefined)).toEqual({ kind: 'auto' })
    expect(parser.parse(42)).toEqual({ kind: 'auto' })
  })
})