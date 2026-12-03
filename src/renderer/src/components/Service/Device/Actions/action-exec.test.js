import { describe, it, expect, vi } from 'vitest'
import { ActionExec } from './action-exec.js'

const spec = {
  type: 'action',
  description: 'Установка громкости',
  requirements: {
    volume: { type: 'number', require: true, default: 12, rules: [{ name: 'min', args: 0 }] },
    comment: { type: 'string', require: false, default: '' },
  },
}

function makeExec(command = vi.fn(async () => ({ ok: true, data: { ok: 1 } }))) {
  return { exec: new ActionExec({ command, service: 'svc-a', device: 'Counter1', action: 'set.volume', spec }), command }
}

describe('ActionExec', () => {
  it('builds descriptors and initial model from spec.requirements on construction', () => {
    const { exec } = makeExec()
    expect(exec.descriptors.map((f) => f.name)).toEqual(['volume', 'comment'])
    expect(exec.model).toEqual({ volume: 12, comment: '' })
    expect(exec.result).toBe(null)
    expect(exec.error).toBe('')
  })

  it('reset rebuilds a cleared form', async () => {
    const { exec } = makeExec()
    exec.model.volume = 99
    exec.result = { x: 1 }
    exec.reset()
    expect(exec.model.volume).toBe(12)
    expect(exec.result).toBe(null)
  })

  it('sends serviceDeviceAction with cleaned payload and keeps the result', async () => {
    const { exec, command } = makeExec()
    exec.model.volume = '35'
    await exec.send()
    expect(command).toHaveBeenCalledWith('serviceDeviceAction', {
      service: 'svc-a',
      device: 'Counter1',
      action: 'set.volume',
      data: { volume: 35 },
    })
    expect(exec.result).toEqual({ ok: 1 })
    expect(exec.sending).toBe(false)
  })

  it('blocks send when a required field is empty (error code, no command)', async () => {
    const { exec, command } = makeExec()
    exec.model.volume = ''
    await exec.send()
    expect(command).not.toHaveBeenCalled()
    expect(exec.error).toBe('required')
  })

  it('keeps the server error text on a failed command', async () => {
    const { exec } = makeExec(vi.fn(async () => ({ ok: false, error: 'Действие запрещено' })))
    await exec.send()
    expect(exec.error).toBe('Действие запрещено')
    expect(exec.result).toBe(null)
  })

  it('empty action spec produces a form without fields', async () => {
    const command = vi.fn(async () => ({ ok: true, data: {} }))
    const exec = new ActionExec({ command, service: 's', device: 'd', action: 'reboot', spec: { type: 'action' } })
    expect(exec.descriptors).toEqual([])
    await exec.send()
    expect(command).toHaveBeenCalledWith('serviceDeviceAction', { service: 's', device: 'd', action: 'reboot', data: {} })
  })
})
