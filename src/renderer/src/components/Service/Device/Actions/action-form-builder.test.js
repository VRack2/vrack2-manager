import { describe, it, expect } from 'vitest'
import { ActionFormBuilder } from './action-form-builder.js'

const requirements = {
  'set.volume': {
    type: 'number',
    require: true,
    default: 12,
    rules: [{ name: 'min', args: 0 }, { name: 'max', args: 100 }, { name: 'integer', args: {} }],
    description: 'Громкость 0-100',
  },
  name: { type: 'string', require: false, default: '', rules: [{ name: 'maxLength', args: 40 }], description: 'имя' },
  on: { type: 'boolean', require: false, default: false, rules: [], description: '' },
}

const builder = new ActionFormBuilder()

describe('ActionFormBuilder', () => {
  it('maps requirements to field descriptors with attrs from subrules', () => {
    const fields = builder.fields(requirements)
    expect(fields.map((f) => f.name)).toEqual(['set.volume', 'name', 'on'])
    expect(fields[0]).toMatchObject({
      name: 'set.volume',
      type: 'number',
      required: true,
      default: 12,
      description: 'Громкость 0-100',
    })
    expect(fields[0].attrs).toEqual({ min: 0, max: 100, step: 1 })
    expect(fields[1].attrs).toEqual({ maxLength: 40 })
    expect(fields[1].required).toBe(false)
  })

  it('expands object fields and array contain rules recursively', () => {
    const req = {
      cfg: { type: 'object', require: true, rules: [{ name: 'fields', args: { x: { type: 'number', require: true } } }] },
      tags: { type: 'array', require: false, rules: [{ name: 'contain', args: { type: 'string' } }] },
    }
    const fields = builder.fields(req)
    expect(fields[0].fields).toHaveLength(1)
    expect(fields[0].fields[0]).toMatchObject({ name: 'x', type: 'number', required: true })
    expect(fields[1].contain).toMatchObject({ type: 'string' })
  })

  it('builds initial model values from defaults', () => {
    const model = builder.initial(requirements)
    expect(model).toEqual({ 'set.volume': 12, name: '', on: false })
  })

  it('payload cleans types, drops empty optional fields and keeps required', () => {
    const fields = builder.fields(requirements)
    const { data, errors } = builder.payload(fields, { 'set.volume': '35', name: '', on: true })
    expect(data).toEqual({ 'set.volume': 35, on: true })
    expect(errors).toEqual({})
  })

  it('payload reports required-but-empty fields as errors', () => {
    const fields = builder.fields(requirements)
    const { data, errors } = builder.payload(fields, { 'set.volume': '', name: 'x' })
    expect(errors).toEqual({ 'set.volume': true })
    expect(data).toEqual({ name: 'x' })
  })

  it('describe renders structure rows with required star, default and description', () => {
    const rows = builder.describe(requirements)
    expect(rows[0].text).toBe('*number = 12 - Громкость 0-100')
    expect(rows[1].text).toBe('string = "" - имя')
  })
})
